export function Icon({name}:{name:'project'|'spark'|'map'|'network'|'chat'|'search'|'bell'|'arrow'|'source'}){
 const paths={project:'M4 5h16v14H4z M8 2v6 M16 2v6',spark:'M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8L12 2z',map:'M3 6l5-3 8 3 5-3v15l-5 3-8-3-5 3V6z M8 3v15 M16 6v15',network:'M6 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M18 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M2 21v-2a4 4 0 0 1 4-4h1 M14 21v-2a4 4 0 0 1 4-4h1',chat:'M4 4h16v12H8l-4 4V4z',search:'M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14z M16 16l5 5',bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',arrow:'M5 12h14 M14 7l5 5-5 5',source:'M8 12a4 4 0 0 1 4-4h4a4 4 0 0 1 0 8h-2 M16 12a4 4 0 0 1-4 4H8a4 4 0 0 1 0-8h2'};
 return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>
}
