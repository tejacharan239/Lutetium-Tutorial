#!/usr/bin/env node
// node src/world/bake/gates.mjs   Searches room for the hand-placed gates (needs every face, slow) and stores the result in ../baked.js.
import fs from 'fs';import {buildStructures} from '../structures.js';
const o={},S=buildStructures(o);const f=new URL('../baked.js',import.meta.url);fs.writeFileSync(f,'// Written by bake/gates.mjs: gate key -> [road length, try]\nexport default '+JSON.stringify(o)+';\n');console.log(Object.keys(o).length,'placed,',S.gates.length,'gates in all');const k={};for(const g of S.gates)k[g.kind]=(k[g.kind]||0)+1;console.log(k);
