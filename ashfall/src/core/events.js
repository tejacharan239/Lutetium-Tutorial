export function emitter(){const m={};return{on(n,f){(m[n]??=[]).push(f)},emit(n,d){for(const f of m[n]||[])f(d)}}}
