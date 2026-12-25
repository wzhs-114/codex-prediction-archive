// Rebuild the checked-in multi-resolution ICO from the launcher artwork.
import {readFileSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const source=new URL('../windows/launcher.svg',import.meta.url);
const target=new URL('../windows/launcher.ico',import.meta.url);
const sizes=[16,20,24,32,40,48,64,96,128,256];
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
try{
  const page=await browser.newPage();
  const data='data:image/svg+xml;base64,'+readFileSync(source).toString('base64');
  const frames=await page.evaluate(async({data,sizes})=>{
    const img=new Image();
    img.src=data;
    await img.decode();
    return sizes.map(size=>{
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=size;
      const ctx=canvas.getContext('2d');
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(img,0,0,size,size);
      return canvas.toDataURL('image/png').split(',')[1];
    });
  },{data,sizes});
  const images=frames.map(frame=>Buffer.from(frame,'base64'));
  // ICONDIR followed by one ICONDIRENTRY per PNG. A zero size denotes 256.
  const directory=Buffer.alloc(6+16*sizes.length);
  directory.writeUInt16LE(1,2);
  directory.writeUInt16LE(sizes.length,4);
  let offset=directory.length;
  images.forEach((image,i)=>{
    const pos=6+16*i;
    directory[pos]=directory[pos+1]=sizes[i]%256;
    directory.writeUInt16LE(1,pos+4);
    directory.writeUInt16LE(32,pos+6);
    directory.writeUInt32LE(image.length,pos+8);
    directory.writeUInt32LE(offset,pos+12);
    offset+=image.length;
  });
  writeFileSync(target,Buffer.concat([directory,...images]));
}finally{await browser.close()}
