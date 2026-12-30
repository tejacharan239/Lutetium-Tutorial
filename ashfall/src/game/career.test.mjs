import {load,rankOf,medalFor,RANKS,PAINTS} from './career.js';let bad=0;const ok=(n,c)=>{if(!c)bad++;console.log(c?'ok  ':'FAIL',n)};
ok('ranks rise',RANKS.every((r,i)=>!i||r[1]>RANKS[i-1][1])&&rankOf(0)===0&&rankOf(2499)===0&&rankOf(2500)===1&&rankOf(1e9)===RANKS.length-1);
ok('broken or old saves are harmless',load('{nope').xp===0&&load('{"xp":"a","gold":-4,"paint":5}').gold===0&&load('{"xp":-5}').xp===0&&load(undefined).paint==='ghost'&&load('{"xp":900,"gold":2}').gold===2);
ok('medals by time',medalFor('patrol',20)==='gold'&&medalFor('patrol',60)==='silver'&&medalFor('patrol',300)==='bronze'&&medalFor('new',10)==='gold');
ok('every paint can be reached',PAINTS.every(p=>p.rank<RANKS.length)&&PAINTS[0].rank===0);process.exit(bad);
