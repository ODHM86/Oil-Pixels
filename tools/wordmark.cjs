// Master artwork. Each string is one scanline of the custom lettering.
// Pixel coordinates remain integral at any integer multiple of the viewBox.
const fs = require('node:fs'),path = require('node:path');
const out=process.argv[2]||'public/assets';
const glyphs={
 O:[
 '......o......',
 '......o......',
 '.....ooo.....',
 '....ooooo....',
 '....ooooo....',
 '...ooooooo...',
 '..oooo.oooo..',
 '.oooo...oooo.',
 '.oho.....ooo.',
 'ohho.....oooa',
 'ohoo.....oooa',
 'oooo.....ooaa',
 'oooo.....oaaa',
 '.oooo...oaaa.',
 '.aooooooaaaa.',
 '..aaooaaaaa..',
 '....aaaaa....'],
 I:['#######','#######','..###..','..###..','..###..','..###..','..###..','..###..','..###..','..###..','#######','#######'],
 L:['###......','###......','###......','###......','###......','###......','###......','###......','###......','#########','#########','#########'],
 P:['########.','#########','#########','###...###','###...###','###...###','#########','########.','###......','###......','###......','###......'],
 X:['###....###','###....###','####..####','.###..###.','..######..','...####...','...####...','..######..','.###..###.','####..####','###....###','###....###'],
 E:['#########','#########','#########','###......','###......','########.','########.','###......','###......','#########','#########','#########'],
 S:['..#######.','.#########','##########','###.......','####......','.#######..','..#######.','......####','.......###','##########','#########.','.#######..']
};
const palettes={
 light:{ink:'#102B3E',accent:'#007C73',o:'#F7A91B',a:'#E57910',h:'#FFF6CC'},
 dark:{ink:'#F0FAF7',accent:'#49E0C4',o:'#FFBC38',a:'#F48919',h:'#FFF7CD'},
 black:{ink:'#000000',accent:'#000000',o:'#000000',a:'#000000',h:'#000000'},
 white:{ink:'#FFFFFF',accent:'#FFFFFF',o:'#FFFFFF',a:'#FFFFFF',h:'#FFFFFF'}
};
function logo(palette,icon=false){
 const colors=palettes[palette],paths={};
 let x=icon?3:0;
 for(const [i,letter] of [...(icon?'O':'OIL PIXELS')].entries()){
  if(letter===' '){x+=4;continue;}
  const rows=glyphs[letter];
  for(const [y,s] of rows.entries()){
   if(s.length!==rows[0].length)throw Error(letter+' '+s);
   for(const m of s.matchAll(/#+|o+|a+|h+/g)){
    const color=colors[m[0][0]==='#'?(i<3?'ink':'accent'):m[0][0]];
    const base=letter==='O'?(icon?1:0):4;
    paths[color]=(paths[color]||'')+'M'+(x+m.index)+' '+(y+base)+'h'+m[0].length+'v1h-'+m[0].length+'z';
   }
  }
  x+=rows[0].length+2;
 }
 const w=icon?19:x-2,h=icon?19:17;
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w*12}" height="${h*12}" role="img" aria-label="Oil Pixels" shape-rendering="crispEdges"><title>Oil Pixels</title>${Object.entries(paths).map(([color,d])=>`<path fill="${color}" d="${d}"/>`).join('')}</svg>\n`;
}
fs.mkdirSync(out,{recursive:true});
for(const mode of Object.keys(palettes))fs.writeFileSync(path.join(out,'oil-pixels-'+mode+'.svg'),logo(mode));
fs.writeFileSync(path.join(out,'mark.svg'),logo('light',true));
