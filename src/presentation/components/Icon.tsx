const paths = {
    book: "M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z",
    card: "M5 4h14v16H5zM9 9h6M9 13h6",
    check: "M5 12.5l4.5 4.5L19 7",
    close: "M5 5l14 14M19 5L5 19",
    game: "M7 8h10a4 4 0 0 1 4 4v1a4 4 0 0 1-7 2.6h-4A4 4 0 0 1 3 13v-1a4 4 0 0 1 4-4zM8 10.5v3M6.5 12h3M15.5 12h0M18 12h0",
    home: "M4 18V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v10zM4 12h16M8 15h0M16 15h0M7 18l-2 3M17 18l2 3",
    list: "M4 6h16M4 12h16M4 18h16",
    next: "M9 5l7 7-7 7",
    prev: "M15 5l-7 7 7 7",
    search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20 20",
    settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM9 14.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
    sound: "M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12",
    star: "M12 4l2.4 5.2 5.6.6-4.2 3.8 1.2 5.6L12 16.4 7 19.2l1.2-5.6L4 9.8l5.6-.6z",
    stop: "M7 7h10v10H7z",
    voice: "M12 4a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V7a3 3 0 0 1 3-3zM6 11.5a6 6 0 0 0 12 0M12 17.5V21",
} as const;

export type IconName = keyof typeof paths;

export function Icon({name}: { name: IconName }) {
    return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]}/></svg>;
}
