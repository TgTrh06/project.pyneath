import {describe,it,expect} from 'vitest';
import type {OcrBoundingBox} from '@pyneath/contracts';
import {trustedBox} from './evidence';
const box:OcrBoundingBox={id:'b',fieldKey:'totalVnd',page:1,text:'100',bbox:[.1,.2,.3,.1],confidence:.99,needsReview:false,source:'measured',coordinateSpace:'normalized-top-left',rotation:0,mapping:'unique'};
describe('evidence provenance',()=>{
 it('accepts a measured unique region with normalized unrotated geometry',()=>expect(trustedBox(box)).toBe(true));
 it.each([{source:'synthetic'},{source:undefined},{mapping:'ambiguous'},{rotation:90},{coordinateSpace:undefined},{bbox:[.9,.2,.3,.1]},{bbox:[NaN,0,.2,.1]}])('rejects uncertain geometry %j',changes=>expect(trustedBox({...box,...changes} as OcrBoundingBox)).toBe(false));
});
