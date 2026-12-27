package app.study.mobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.IntentSender;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.widget.Toast;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.security.MessageDigest;
import java.util.Locale;
import javax.net.ssl.HttpsURLConnection;

/**
 * 应用内下载一个 APK，再交给系统安装器。
 *
 * 更新包与手机端语音引擎包走同一条路：它们是两个不同的包，流程一模一样，差别只在
 * 下载地址、会话要不要声明目标包名，以及几句提示的措辞。复制一份实现出来，两边就会
 * 各自演化，最后只有一边记得校验哈希。
 *
 * 普通应用没有静默安装的权限，能做到的只有「自己下载、自己校验、自己拉起系统安装器」；
 * 系统确认界面上那一次点击跳不过去，但用户不用再打开浏览器去找下好的文件。
 *
 * 字节直接写进 PackageInstaller 会话，不落成文件：不要存储权限，不引 FileProvider，
 * 校验不过也留不下一个几十 MB 的残包——装完也不需要再去删安装包。
 */
final class ApkInstaller {
    /**
     * 要装的东西。
     *
     * self 为真表示装的是本应用：会话必须声明目标包名，系统才按「原地更新」处理，
     * 学习记录跟着保留。sha256 是整包应有的哈希，对不上就不安装：本应用的来自
     * version.json，语音引擎的写死在 BuildConfig.ENGINE_APK_SHA256。为空时只校验长度与
     * APK 魔数，签名交给系统安装器验证。afterInstall 是装成功后要做的事，装本应用时用不上——
     * 那一刻进程会被系统杀掉。
     */
    record Job(String url, String sha256, boolean self, Texts texts, Runnable afterInstall) {}

    /** 同一条路上不同的说法：开始提示、通知标题、授权说明。 */
    record Texts(int started, int title, int permission) {}

    private static final String CHANNEL = "app-updates";
    private static final String ACTION_CANCEL = BuildConfig.APPLICATION_ID + ".install.CANCEL";
    private static final String ACTION_RESULT = BuildConfig.APPLICATION_ID + ".install.RESULT";
    private static final int NOTIFICATION = 1;
    /** 一个 APK 一定是 zip：前四个字节是 PK\3\4。 */
    private static final byte[] ZIP_MAGIC = {'P', 'K', 3, 4};

    private final Activity activity;
    private final BroadcastReceiver receiver;
    private volatile boolean running;
    private volatile boolean cancelled;
    private volatile boolean closed;
    /** 等「允许安装未知应用」授权回来之后要接着做的事。 */
    private volatile Job pending;
    /** 正在装（或刚装完）的那一份，下载线程需要它的地址与哈希。 */
    private volatile Job job;
    /** 系统安装器交回来的确认界面；App 在后台时只能由用户点通知拉起。 */
    private volatile Intent confirmation;
    // 下载线程与安装结果回调都会刷新通知，节流标记要跨线程可见。
    private volatile int shownPercent = -1;
    private volatile long shownBytes;
    /** Activity 是否在前台（onResume 与 onPause 之间）。只在主线程读写。 */
    private boolean foreground;
    /** 这次安装的确认界面已经拉起过：从它返回时不再重复弹。只在主线程读写。 */
    private boolean confirmationLaunched;

    ApkInstaller(Activity activity) {
        this.activity = activity;
        this.receiver = new ResultReceiver();
        IntentFilter filter = new IntentFilter();
        filter.addAction(ACTION_CANCEL);
        filter.addAction(ACTION_RESULT);
        // 只在进程内收发：取消与安装结果都是本应用自己发的。
        if (Build.VERSION.SDK_INT >= 33) activity.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED);
        else activity.registerReceiver(receiver, filter);
        // 装完新包时进程会被系统杀掉，那条「等待确认安装」的通知来不及撤，这里补一刀。
        cancelNotification();
    }

    /**
     * 手上有活儿没干完：正在下载、等授权，或者已经交给系统安装器、正等用户点确认。
     *
     * 最后一种最容易漏：下载线程在 commit 之后就把 running 置回 false，可系统确认界面
     * 还挂着。这段时间里 start() 与检查更新都会放行，第二次下载会另开一个安装会话，
     * 两个会话抢同一个包名，用户看到的是「安装」按钮点了没反应。
     */
    boolean busy() { return running || pending != null || confirmation != null; }

    /** 入口：没授权就先要授权，授权过了直接开始下载。 */
    void start(Job task) {
        if (busy()) { toast(R.string.install_busy); return; }
        if (!activity.getPackageManager().canRequestPackageInstalls()) {
            pending = task;
            askInstallPermission();
            return;
        }
        requestNotificationPermission();
        download(task);
    }

    /** 从系统设置页回来：授权过了就接着下，没授权就明说。 */
    void resume() {
        foreground = true;
        // 确认界面弹过、用户也回到了 App，系统安装器却一直没给结果：那次安装多半已经作废。
        // 留着这个 Intent 会让 busy() 永远为真，之后再也检查不了更新——宁可放过这一次，
        // 也不要让更新检查从此卡死。通知不撤：它上面的入口仍然指向那个确认界面，
        // 万一安装还等着用户点，撤了就再没有别的路能走完它。
        if (confirmationLaunched && confirmation != null) confirmation = null;
        // 后台下载完、又没有通知可点（通知权限被拒）时，确认界面留到回到前台这一刻再弹。
        launchConfirmation();
        Job waiting = pending;
        if (waiting == null) return;
        clearPendingInstall();
        if (activity.getPackageManager().canRequestPackageInstalls()) {
            requestNotificationPermission();
            download(waiting);
        } else {
            toast(R.string.install_permission_denied);
        }
    }

    void close() {
        closed = true;
        cancelled = true;
        try { activity.unregisterReceiver(receiver); } catch (IllegalArgumentException notRegistered) { /* 已注销 */ }
        cancelNotification();
    }

    /**
     * 退路：下载走不通时，把地址交给浏览器。
     *
     * 哈希同时用来破缓存：文件名永远不变，没有它的话浏览器或下载管理器可能直接
     * 返回已经存过的包。没有哈希的包就原样给地址。
     */
    static void openInBrowser(Activity activity, String url, String hash) {
        String address = hash == null ? url : url + "?v=" + Uri.encode(AppUpdates.shortHash(hash));
        try { activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(address))); }
        catch (ActivityNotFoundException error) { Toast.makeText(activity, R.string.install_no_browser, Toast.LENGTH_LONG).show(); }
    }

    // ---- 授权 ----

    private void askInstallPermission() {
        Job waiting = pending;
        if (waiting == null) return;
        new AlertDialog.Builder(activity).setTitle(R.string.install_permission_title)
            .setMessage(waiting.texts().permission())
            .setPositiveButton(R.string.install_permission_settings, (dialog, which) -> openInstallSettings())
            .setNegativeButton(R.string.later, (dialog, which) -> clearPendingInstall())
            // 返回键或点框外关闭也要清掉待办，否则 busy() 一直为真，检查更新卡在「正在进行」。
            .setOnCancelListener(dialog -> clearPendingInstall())
            .show();
    }

    void pause() { foreground = false; }

    /**
     * 拉起系统的安装确认界面。只在前台做：Android 10 起后台不许直接拉起界面。
     * 判断用的是 Activity 的前后台状态而不是窗口焦点——下拉通知栏、弹着对话框时
     * 窗口没有焦点，但 Activity 仍在前台，照样可以拉起。
     */
    private void launchConfirmation() {
        Intent confirm = confirmation;
        if (confirm == null || confirmationLaunched || !foreground
            || closed || activity.isFinishing() || activity.isDestroyed()) return;
        confirmationLaunched = true;
        try { activity.startActivity(confirm); }
        // 没拉起来就当没弹过，下次回到前台再试；通知上的入口也还在。
        catch (RuntimeException blocked) { confirmationLaunched = false; }
    }

    private void clearPendingInstall() { pending = null; }

    private void openInstallSettings() {
        Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:" + activity.getPackageName()));
        try { activity.startActivity(settings); }
        catch (RuntimeException unsupported) {
            // 少数 ROM 没有这一页：退化成让用户自己用浏览器装。
            Job waiting = pending;
            clearPendingInstall();
            toast(R.string.install_permission_missing);
            if (waiting != null) openInBrowser(activity, waiting.url(), waiting.sha256());
        }
    }

    /** Android 13 起通知要运行时授权；不给也继续下载，只是看不到进度。 */
    private void requestNotificationPermission() {
        if (Build.VERSION.SDK_INT < 33) return;
        if (activity.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED) return;
        activity.requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, NOTIFICATION);
    }

    // ---- 下载与安装 ----

    private void download(Job task) {
        running = true;
        cancelled = false;
        job = task;
        confirmation = null;
        confirmationLaunched = false;
        shownPercent = -1;
        shownBytes = 0;
        toast(task.texts().started());
        new Thread(() -> {
            HttpsURLConnection connection = null;
            PackageInstaller.Session session = null;
            try {
                connection = open(task.url(), task.sha256());
                long total = connection.getContentLengthLong();
                session = openSession(task, total);
                String actual = copy(connection.getInputStream(), session, total, task.sha256());
                session.commit(resultSender());
                session = null;
                waitingForInstall(task);
            } catch (Cancelled cancelledDownload) {
                abandon(session);
                cancelNotification();
                toast(R.string.install_cancelled);
            } catch (Exception error) {
                abandon(session);
                failed(task);
            } finally {
                if (connection != null) connection.disconnect();
                running = false;
            }
        }, "app-install-download").start();
    }

    private HttpsURLConnection open(String url, String hash) throws IOException {
        // 哈希同时用来破缓存：文件名永远不变，没有它的话 CDN 可能直接给出旧包。
        String address = hash == null ? url : url + "?v=" + Uri.encode(AppUpdates.shortHash(hash));
        HttpsURLConnection connection = (HttpsURLConnection) URI.create(address).toURL().openConnection();
        connection.setConnectTimeout(8000);
        connection.setReadTimeout(15000);
        // 站点换域名时 github.io 会 301；HttpURLConnection 只跟随同协议跳转，https 不会掉到 http。
        connection.setInstanceFollowRedirects(true);
        connection.setUseCaches(false);
        if (connection.getResponseCode() != 200) throw new IOException("Package is unavailable");
        if (!"https".equals(connection.getURL().getProtocol())) throw new IOException("Package must be served over HTTPS");
        return connection;
    }

    private PackageInstaller.Session openSession(Job task, long total) throws IOException {
        PackageInstaller installer = activity.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params =
            new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        // 只给自己声明包名：装语音引擎时由系统从 APK 里读它自己的身份，
        // 写死本应用的包名反而会让系统以为这是本应用的更新包。
        if (task.self()) params.setAppPackageName(activity.getPackageName());
        if (total > 0) params.setSize(total);
        return installer.openSession(installer.createSession(params));
    }

    /**
     * 边写会话边算哈希；返回整包的 sha256，长度或哈希不对由调用方丢弃会话。
     *
     * expected 为空表示这份包没有已知的哈希：那就只要求「下全了」且确实是个 APK，
     * 内容真伪交给系统安装器验签名。
     */
    private String copy(InputStream raw, PackageInstaller.Session session, long total, String expected) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        long done = 0;
        byte[] head = new byte[ZIP_MAGIC.length];
        int headRead = 0;
        boolean checked = false;
        try (InputStream input = raw; OutputStream output = session.openWrite("base.apk", 0, total > 0 ? total : -1)) {
            byte[] chunk = new byte[64 * 1024];
            int count;
            while ((count = input.read(chunk)) != -1) {
                if (cancelled || closed) throw new Cancelled();
                if (!checked) {
                    int take = Math.min(count, head.length - headRead);
                    System.arraycopy(chunk, 0, head, headRead, take);
                    headRead += take;
                    if (headRead == head.length) {
                        // 出错时服务器可能返回一页 HTML 却仍然是 200：先看一眼魔数，
                        // 免得把一个网页塞进安装会话，等系统报一句看不懂的错。
                        if (!isZip(head)) throw new IOException("Package is not an APK");
                        checked = true;
                    }
                }
                output.write(chunk, 0, count);
                digest.update(chunk, 0, count);
                done += count;
                progress(done, total);
            }
            // 不到 4 字节时循环里永远凑不齐魔数（服务器回 200 + 空体就是这样），
            // 这里补一刀，否则空包会一路走到 session.commit。
            if (!checked && !isZip(head)) throw new IOException("Package is not an APK");
            output.flush();
            session.fsync(output);
        }
        // 提前断流时哈希必然不对，这里先给一个更直白的理由。
        if (!complete(done, total)) throw new IOException("Package is shorter than announced");
        String actual = hex(digest.digest());
        if (expected != null && !expected.equals(actual)) throw new IOException("Package content does not match");
        return actual;
    }

    private IntentSender resultSender() {
        Intent intent = new Intent(ACTION_RESULT).setPackage(activity.getPackageName());
        // 安装结果由系统往这个 Intent 里填 extra，31 起必须显式声明可变。
        int flags = PendingIntent.FLAG_UPDATE_CURRENT
            | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
        return PendingIntent.getBroadcast(activity, 0, intent, flags).getIntentSender();
    }

    private void abandon(PackageInstaller.Session session) {
        if (session == null) return;
        try { session.abandon(); } catch (RuntimeException gone) { /* 会话已被系统回收 */ }
    }

    // ---- 通知与提示 ----

    private void progress(long done, long total) {
        int percent = percent(done, total);
        // 已知总长按 1% 节流，未知总长按 1 MB 节流：九十兆的包不能每 64 KB 刷一次通知。
        if (percent >= 0) {
            if (percent == shownPercent) return;
        } else if (done - shownBytes < 1024 * 1024) return;
        shownPercent = percent;
        shownBytes = done;
        Job task = job;
        if (task == null) return;
        post(notification(task)
            .setProgress(100, Math.max(percent, 0), percent < 0)
            .setContentText(percent >= 0
                ? percent + "% · " + megabytes(done) + " / " + megabytes(total)
                : megabytes(done))
            .setOngoing(true)
            .build());
    }

    /** 已交给系统：通知不再是进度条，改为提醒用户去系统界面上确认。 */
    private void waitingForInstall(Job task) {
        shownPercent = -1;
        Notification.Builder builder = notification(task).setOngoing(false).setAutoCancel(true)
            .setProgress(0, 0, false)
            .setContentText(activity.getString(R.string.install_notification_waiting));
        // 安装回调可能比下载线程先到，两条路径都读当前保存的确认界面，先到的那条不会被后到的覆盖掉。
        Intent confirm = confirmation;
        if (confirm != null) builder.setContentIntent(confirmationSender(confirm));
        post(builder.build());
    }

    private Notification.Builder notification(Job task) {
        channel();
        // 图标复用系统的下载图标：一个只在通知栏露面的进度条不值得往包里塞一份素材。
        Icon icon = Icon.createWithResource(activity, android.R.drawable.stat_sys_download);
        return new Notification.Builder(activity, CHANNEL)
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle(activity.getString(task.texts().title()))
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .addAction(new Notification.Action.Builder(icon, activity.getString(R.string.install_cancel), cancelSender()).build());
    }

    private void channel() {
        NotificationManager manager = activity.getSystemService(NotificationManager.class);
        if (manager == null) return;
        // 频道 id 沿用 app-updates（老版本已经建过，换 id 会在设置里多出一条空频道）。
        // 每次都建一遍：已存在时只有名字会被更新，用户调过的通知级别不受影响。
        NotificationChannel channel = new NotificationChannel(CHANNEL,
            activity.getString(R.string.install_channel), NotificationManager.IMPORTANCE_LOW);
        channel.setShowBadge(false);
        manager.createNotificationChannel(channel);
    }

    private PendingIntent cancelSender() {
        Intent intent = new Intent(ACTION_CANCEL).setPackage(activity.getPackageName());
        return PendingIntent.getBroadcast(activity, 1, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_IMMUTABLE : 0));
    }

    /** 系统给的确认界面挂到通知上：后台下载完成时，点击通知是拉起它的合法入口。 */
    private PendingIntent confirmationSender(Intent confirm) {
        // 从通知启动相当于非 Activity context，必须带 NEW_TASK；复制一份，不改系统传来的 Intent。
        Intent intent = new Intent(confirm).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT
            | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getActivity(activity, 2, intent, flags);
    }

    /** 没授权通知时 notify 会被静默丢掉，这里先看一眼，免得白忙。 */
    private void post(Notification notification) {
        if (Build.VERSION.SDK_INT >= 33 && activity.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED) return;
        NotificationManager manager = activity.getSystemService(NotificationManager.class);
        if (manager != null) manager.notify(NOTIFICATION, notification);
    }

    private void cancelNotification() {
        NotificationManager manager = activity.getSystemService(NotificationManager.class);
        if (manager != null) manager.cancel(NOTIFICATION);
    }

    private void failed(Job task) {
        cancelNotification();
        activity.runOnUiThread(() -> {
            if (closed || activity.isFinishing() || activity.isDestroyed()) return;
            new AlertDialog.Builder(activity).setTitle(R.string.install_failed_title)
                .setMessage(R.string.install_failed_message)
                .setPositiveButton(R.string.install_use_browser, (dialog, which) -> openInBrowser(activity, task.url(), task.sha256()))
                .setNegativeButton(R.string.later, null).show();
        });
    }

    private void toast(int text) {
        activity.runOnUiThread(() -> {
            if (!closed) Toast.makeText(activity, text, Toast.LENGTH_SHORT).show();
        });
    }

    // ---- 纯计算，便于在设备上单测 ----

    /** 未知总长时返回 -1，调用方据此改成不确定进度条。 */
    static int percent(long done, long total) {
        if (total <= 0) return -1;
        long value = done * 100 / total;
        return (int) Math.max(0, Math.min(100, value));
    }

    /** 服务器没给 Content-Length 时无从比较，按「完整」处理。 */
    static boolean complete(long received, long declared) {
        return declared <= 0 || received == declared;
    }

    /** APK 一定是 zip；只认魔数，够挡掉一页 HTML 就够了。 */
    static boolean isZip(byte[] head) {
        if (head == null || head.length < ZIP_MAGIC.length) return false;
        for (int index = 0; index < ZIP_MAGIC.length; index++) if (head[index] != ZIP_MAGIC[index]) return false;
        return true;
    }

    static String megabytes(long bytes) {
        return String.format(Locale.ROOT, "%.1f MB", bytes / 1048576.0);
    }

    static String hex(byte[] digest) {
        StringBuilder text = new StringBuilder(digest.length * 2);
        for (byte value : digest) text.append(String.format("%02x", value));
        return text.toString();
    }

    private static final class Cancelled extends IOException {
        private static final long serialVersionUID = 1L;
    }

    private final class ResultReceiver extends BroadcastReceiver {
        @SuppressWarnings("deprecation")
        @Override public void onReceive(Context context, Intent intent) {
            if (ACTION_CANCEL.equals(intent.getAction())) { cancelled = true; return; }
            if (!ACTION_RESULT.equals(intent.getAction())) return;
            int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (status == PackageInstaller.STATUS_SUCCESS) {
                confirmation = null;
                cancelNotification();
                installFinished();
                return;
            }
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                // 系统安装器把确认界面交回给我们启动，这一步不做就什么都不会弹。
                Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirm == null) return;
                confirmation = confirm;
                Job task = job;
                // Android 10 起后台不许直接拉起界面：先把入口挂到通知上；在前台就立刻弹，
                // 在后台就留着，回到前台时由 resume() 弹。
                if (task != null) waitingForInstall(task);
                launchConfirmation();
                return;
            }
            // 安装被取消或失败：这次的确认界面作废，回到前台时不能再弹。
            confirmation = null;
            cancelNotification();
            toast(R.string.install_install_failed);
        }
    }

    /** 装好了：装的是别人的包时，App 还活着，接着做这次安装交代的事。 */
    private void installFinished() {
        Job task = job;
        job = null;
        if (task == null || task.afterInstall() == null) return;
        activity.runOnUiThread(() -> {
            if (closed || activity.isFinishing() || activity.isDestroyed()) return;
            task.afterInstall().run();
        });
    }
}
