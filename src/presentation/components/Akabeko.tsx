/** 赤べこ：会津的摇头红牛。只在答对、合格和空白页出现；happy 眯眼笑，waiting 睁着眼等人。 */
export function Akabeko({mood = "waiting"}: { mood?: "happy" | "waiting" }) {
    return (
        <svg className={"akabeko is-" + mood} viewBox="0 0 560 430" aria-hidden="true">
            <ellipse className="akabeko-shadow" cx="250" cy="408" rx="215" ry="15"/>
            <path d="M92 214C66 208 52 236 62 268 68 286 60 296 50 304" fill="none" stroke="#231815" strokeWidth="9" strokeLinecap="round"/>
            <path d="M52 298q-20 18-10 34 20-4 20-30z" fill="#231815"/>
            <path d="M82 232C78 150 150 118 246 120 344 118 404 152 404 232V382Q404 402 384 402H336Q316 402 316 382V330Q246 346 178 330V382Q178 402 158 402H102Q82 402 82 382Z" fill="#d9321f"/>
            <path d="M82 372h96v10q0 20-20 20h-56q-20 0-20-20zM316 372h88v10q0 20-20 20h-48q-20 0-20-20z" fill="#231815"/>
            <path d="M82 366h96M316 366h88" stroke="#fffdf8" strokeWidth="7"/>
            <path d="M160 134C196 118 296 116 330 131 326 178 292 196 246 196 200 196 166 178 160 134Z" fill="#fffdf8"/>
            <path d="M176 137C208 124 284 123 314 135 308 168 280 181 246 181 212 181 184 168 176 137Z" fill="#1c5b82"/>
            <path d="M246 164c-16 0-18-22 0-23 22 0 24 32-2 32M206 152c-10-2-8-15 3-13 12 3 8 20-6 18M284 152c10-2 8-15-3-13-12 3-8 20 6 18"
                  fill="none" stroke="#fffdf8" strokeWidth="5" strokeLinecap="round"/>
            {[[134, 268, 33], [236, 272, 40]].map(([x, y, r]) => <g key={x}>
                <circle cx={x} cy={y} r={r} fill="#231815"/>
                <circle cx={x} cy={y} r={r + 9} fill="none" stroke="#fffdf8" strokeWidth="7" strokeDasharray=".1 13.4" strokeLinecap="round"/>
                <circle cx={x} cy={y} r={r * 0.42} fill="#f6b51e"/>
            </g>)}
            <g className="akabeko-head">
                <path d="M322 96C300 84 270 92 262 112 284 132 312 132 332 122ZM486 96C508 84 536 92 540 112 520 132 494 132 476 122Z" fill="#d9321f"/>
                <path d="M318 104C304 98 288 102 281 111 296 121 314 121 328 116ZM490 104C504 98 518 102 526 111 512 121 494 121 480 116Z" fill="#f58f86"/>
                <path d="M340 78C322 62 322 36 336 20 346 40 360 50 374 58ZM468 78C486 62 486 36 472 20 462 40 448 50 434 58Z" fill="#f6b51e"/>
                <path d="M314 140C308 76 352 50 404 50 456 50 500 76 494 140 492 176 498 200 490 226 480 260 446 270 404 270 362 270 328 260 318 226 310 200 316 176 314 140Z" fill="#d9321f"/>
                <path d="M404 50C388 50 374 53 362 58Q376 92 404 96 432 92 446 58C434 53 420 50 404 50Z" fill="#231815"/>
                <path d="M404 112v.1M386 106v.1M422 106v.1M371 96v.1M437 96v.1" stroke="#fffdf8" strokeWidth="10" strokeLinecap="round"/>
                <ellipse cx="358" cy="146" rx="23" ry="25" fill="#fffdf8"/>
                <ellipse cx="450" cy="146" rx="23" ry="25" fill="#fffdf8"/>
                {mood === "happy"
                    ? <path d="M343 150q15-20 30 0M435 150q15-20 30 0" fill="none" stroke="#231815" strokeWidth="8" strokeLinecap="round"/>
                    : <>
                        <ellipse cx="361" cy="148" rx="14" ry="16" fill="#231815"/>
                        <ellipse cx="447" cy="148" rx="14" ry="16" fill="#231815"/>
                        <circle cx="366" cy="142" r="5" fill="#fffdf8"/>
                        <circle cx="452" cy="142" r="5" fill="#fffdf8"/>
                    </>}
                <path d="M334 116q18-14 36-6M474 116q-18-14-36-6" fill="none" stroke="#231815" strokeWidth="8" strokeLinecap="round"/>
                <path d="M334 214C334 188 366 182 404 182 442 182 474 188 474 214 474 246 442 256 404 256 366 256 334 246 334 214Z" fill="#fffdf8"/>
                <ellipse cx="382" cy="206" rx="7" ry="9" fill="#231815"/>
                <ellipse cx="426" cy="206" rx="7" ry="9" fill="#231815"/>
                <path d="M382 230q22 15 44 0" fill="none" stroke="#231815" strokeWidth="6" strokeLinecap="round"/>
                <circle cx="332" cy="186" r="13" fill="#f58f86"/>
                <circle cx="476" cy="186" r="13" fill="#f58f86"/>
            </g>
            <path d="M330 258Q404 300 474 258" fill="none" stroke="#f6b51e" strokeWidth="13" strokeLinecap="round"/>
            <circle cx="404" cy="292" r="19" fill="#f6b51e"/>
            <path d="M392 294h24M404 294v14" stroke="#231815" strokeWidth="5" strokeLinecap="round"/>
        </svg>
    );
}
