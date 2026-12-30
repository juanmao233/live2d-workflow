// Small numeric input vectors for the codecs and scanline checks. No project data.
// Write only inside a test-owned scratch directory. Do not reuse as review evidence.
import fs from 'node:fs';
import path from 'node:path';
import {PNG} from 'pngjs';
import jpeg from 'jpeg-js';

export function pixels(directory,name,rows,{jpegQuality}={}) {
 const input={width:rows[0].length,height:rows.length,data:Buffer.from(rows.flat(2))};
 const file=path.join(directory,name);
 const bytes=jpegQuality?jpeg.encode(input,jpegQuality).data:PNG.sync.write(input);
 fs.writeFileSync(file,bytes,{flag:'wx'});
 return file;
}

export function samples(directory){
 const z=[0,0,0,0],h=[255,10,50,0],a=[50,50,50,255],b=[100,120,130,128],c=[255,255,255,255];
 const first=[z,a,b,z,z,z,a,z],second=[z,b,a,z,z,z,b,z],edge=[z,z,z,z,z,z,z,z];
 const reference=[edge,first,second,first,edge];
 return {
  ref:pixels(directory,'reference.png',reference),
  hidden:pixels(directory,'hidden-rgb.png',reference.map(row=>row.map(pixel=>pixel===z?h:pixel))),
  changed:pixels(directory,'changed.png',[edge,first,[z,b,a,a,b,c,b,z],first,edge]),
  narrow:pixels(directory,'narrow.png',[[z,a,z],[z,z,z]]),
  solid:pixels(directory,'opaque.png',[[c,c,c,c],[c,a,a,c],[c,c,c,c]]),
  jpeg:pixels(directory,'lossy.jpg',[[a,c,a,c],[c,c,a,a],[c,a,c,a],[c,a,a,c]],{jpegQuality:95}),
  other:pixels(directory,'other.jpg',[[c,a,c,a],[a,a,c,c],[a,c,a,c],[a,c,c,a]],{jpegQuality:95})
 }
}

export function drawingRecord(){
 return {body:'body.png',face:'face.jpg',board:'board.png',overlay:'overlay.png',
 bodyNotes:'TEST body',faceNotes:'TEST face',items:[{id:'Hair',file:'study.png',visible:'TEST line',inferred:'TEST root',decision:'TEST keep',
 crop:[0,0,3,2],target:[1,1,4,3],scale:1,anchors:[{name:'A',src:[0,0],dst:[1,1]},{name:'B',src:[2,1],dst:[3,2]}]}]};
}
export function prepFiles(d,files){
 for(const [name,key] of Object.entries({'body.png':'solid','face.jpg':'jpeg','board.png':'ref','overlay.png':'changed','study.png':'narrow','flowGuide.jpg':'other'}))fs.copyFileSync(files[key],path.join(d,name));
}
