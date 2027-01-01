import {springProfile,snapFits,seatDepth,socketWall} from './solid-snap.js'
import {faceID} from './solid-project.js'

export function snapGuide({d,group,fit,ids,dims,press,clearance}){
 const joint=group==='joint',pilot=group==='pilot',count=ids.length,id='ABC'[fit]
 return [
 'HEX STUDIO    /    QUILLS    /    SNAP FIT',
 joint?'One joint    /    Test the clip and socket':pilot?'Five seats    /    Check the final opening':'Full frame    /    30 identical quills',
 '',
 'Fit, holding force and service life have not been measured on a physical print.',
 joint?'Print this joint before committing to a frame.':'Each quill prints in one piece with its base and socket.',
 'All STLs use millimeters. Slice at 100% in the supplied orientation.',
 'Each file is one part. Arrange copies on the bed in your slicer.',
 'Seat or frame envelope    '+dims.map(x=>x.toFixed(1)).join(' × ')+' mm before supports',
 'Shell diameter    '+d.size.toFixed(1)+' mm    /    Miter clearance    '+d.gap.toFixed(2)+' mm',
 'Quill rise    '+d.rise+' mm    /    Tip width    '+Math.round(100*d.tip)+'% of base width',
 ...(!joint?[count*(count-1)/2+' quill pairs checked along straight strokes. Smallest modeled separation    '+clearance.toFixed(2)+' mm.',
 'This leaves little allowance for drift. Verify printed alignment before engaging a catch.']:[]),
 '',
 '01    PRINT',
 ...(joint?[
 'Start with one seat, one socket sample and clip A. The sample is cut from the inside of F30.',
 'Keep the pins up, socket opening down and clip flat on its broad side.',
 'Clips A, B and C have 0.35, 0.50 and 0.65 mm of nominal hook engagement per side.',
 'They change the quill end only. Try the lightest hold first. Print a fresh pair of',
 'samples for each fit if needed. Do not rely on the joint releasing without damage.'
 ]:[
 'Try the one-joint kit first.'+(pilot?'':' Confirm the five-seat test before printing a full frame.'),
 'Print one open frame, '+count+' copies of clip '+id+' and '+count+' copies of the same quill.',
 'The frame rests on two small pin tips under '+(pilot?'F30':'F01')+'. Use removable support beneath the',
 'seat and every floating rib. Inspect the first layers, support access and room for a',
 'brim or raft. If you cannot reach the slot exits to remove support, stop here.',
 'Remove all support through the open ribs. Inspect both pins and each 4 × 9 mm slot.',
 'The F-numbers on the map identify seats. Any quill fits any seat.',
 'Each quill prints tip up with the pierced base on the bed. Keep its socket clear.',
 'The separate clip prints flat on its broad side. Do not rotate it upright.'
 ]),
 'Print the clip pusher once, broad end down. It can be reused for every joint.',
 'Use a ductile, well-bonded filament for the spring. Try PETG on a calibrated profile.',
 'Check the slicer shows both spring arms as continuous paths. Inspect the 4 mm socket',
 'roof span. Keep supports out of the enclosed catch recess. Clear first-layer flare.',
 '',
 '02    DRY FIT WITHOUT CLIPS',
 ...(joint?['Try the socket on the pins and lift it straight off. Support the seat on two blocks',
 'with a gap under the slot for both hooks. Leave the gap open throughout the test.']:[
 'Try every quill on its pins. Tape F26–F29 in position without clips and lower F30',
 'between them. Mark its matching acute corners on tape before the underside disappears.',
 'Confirm F30 sits flush and comes straight back out. Remove the quills. Stop on any bind.',
 'Support the frame on a padded cradle. Keep the load off all points and exposed hooks.'
 ]),
 '',
 '03    FIT THE CLIPS',
 'Use the section drawing. Push the SHORT fork through the seat from the pin side.',
 'Place the stem of the pusher between the long arms. Press straight on the solid web.',
 'Remove the pusher. Do not push on the hooks.',
 'The two small hooks must clear the back and relax. The wider shoulder stops on the front.',
 'The long fork points outward. Support the seat next to the slot. Never force a tight fit.',
 ...(joint?[
 'Align the socket block over the long fork, holes toward the pins.',
 'Press squarely on the top of the block.'
 ]:[
 'Fit all clips before the first quill. Inspect both catches through the open ribs.',
 '',
 '04    SEAT ONE QUILL AT A TIME',
 'Order    '+ids.map(faceID).join('  '),
 'Rotate the next seat upward. Match the marks and slide the socket straight onto the',
 'long fork. Pause about 2 mm short. Check for an even gap before engaging both pins.',
 'If it stops at the pins, withdraw and realign before the click. Do not twist.',
 'Press F30 last from outside, surrounded by its four seated neighbors.',
 '',
 'USING THE SEATING SLEEVE',
 press.instructions
 ]),
 '',
 'AFTER EACH PRESS',
 'The base should sit flat on both lands. Check for a gap, rocking, cracks, whitening or',
 'a loose spring. Stop for any of these or if a hook remains bent. A click alone proves little.',
 'Use the lightest clip that holds on a gentle pull without damaging either part.',
 'Keep the model on the bench for testing. Do not hang it by a quill.',
 '',
 'EDIT OR PRINT ANOTHER KIT',
 'Open 05 - Edit in Studio/design.hex.json in Hex Studio. Adjust the quill in Shape.',
 'Choose Export to real life to download the joint test, five-seat test or full frame.'
 ].join('\r\n')+'\r\n'
}

// A central section through both hooks. The offset between the three
// parts is exaggerated only in the left view. Both use identical scale.
export function snapDiagram(fit){
 const k=10,pt=pts=>pts.map(([a,b])=>[a*k,-b*k].join(',')).join(' ')
 const text=(x,y,t,size=15,c='#402b2a')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+c+'">'+t+'</text>'
 const shape=(p,color,x,y)=>'<polygon transform="translate('+x+' '+y+')" fill="'+color+'" stroke="#382029" stroke-width="1.2" stroke-linejoin="round" points="'+pt(p)+'"/>'
 const right=socketWall
 const socket=[[-17,16],[-17,0],...right.map(([x,z])=>[-x,z]),...right.slice().reverse(),[17,0],[17,16]]
 const seat=[[5.1,0],[4.5,-.6],[4.5,-seatDepth],[17,-seatDepth],[17,0]]
 const view=(x,y,gap)=>shape(socket,'#efb060',x,y-22*gap*k)+shape(springProfile(snapFits[fit]),'#4ec6af',x,y-8*gap*k)+
  [1,-1].map(d=>shape(seat.map(([a,b])=>[a*d,b]),'#9dcfec',x,y)).join('')
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 690" font-family="Segoe UI,Arial,sans-serif">'+
  '<title>Quills · A section through the spring clip</title><rect width="1000" height="690" fill="#f9f0e3"/>'+
  text(42,40,'HEX STUDIO    /    QUILLS    /    CLIP '+('ABC'[fit]),14,'#8e422f')+text(42,82,'How the hidden joint seats',33)+
  text(42,114,'Cut through the center of the socket. The two locating pins are outside this section.')+
  '<path d="M500 145V608" stroke="#cfb7a1"/>'+view(243,542,1)+view(747,419,0)+
  text(73,145,'1    Press the short fork into the frame.',18)+
  text(73,207,'Quill base',16)+text(72,312,'Long fork',15)+text(72,461,'Shoulder',15)+text(73,525,'Short fork',15)+text(79,575,'Seat',15)+
  text(571,145,'2    Press the quill straight onto the clip.',18)+
  text(578,228,'The long fork catches behind the inner ledge.')+
  text(578,530,'Both short hooks clear the back of the frame.')+
  text(578,557,'The shoulder rests on the top of the seat.')+
  '<path d="M150 306H173 M148 455H189 M155 520L201 518 M695 238L677 313 M742 510L795 476" stroke="#914326" stroke-width="1.4" fill="none"/>'+
  text(42,652,'Inspect the first fit on the bench. Stop if a hook cracks, stays bent or prevents the base from sitting flush.',16)+'</svg>'
}
