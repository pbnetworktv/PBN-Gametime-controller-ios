import {mkdir,copyFile} from 'node:fs/promises';
import {resolve} from 'node:path';
export async function drawAssets(dir){
  await mkdir(dir,{recursive:true});
  const files={
    'zip.js':'fflate/umd/index.js',
    'ocr.js':'tesseract.js/dist/tesseract.min.js',
    'worker.min.js':'tesseract.js/dist/worker.min.js',
    'tesseract-core-lstm.wasm.js':'tesseract.js-core/tesseract-core-lstm.wasm.js',
    'eng.traineddata.gz':'@tesseract.js-data/eng/4.0.0/eng.traineddata.gz',
    'pdf.mjs':'pdfjs-dist/legacy/build/pdf.min.mjs',
    'pdf.worker.mjs':'pdfjs-dist/legacy/build/pdf.worker.min.mjs'
  };
  await Promise.all(Object.entries(files).map(([name,path])=>copyFile(resolve('node_modules',path),resolve(dir,name))));
}
