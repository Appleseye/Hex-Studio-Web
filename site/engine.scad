eps = 0.02;
a = hex_width/2;
r = a/cos(30);
pitch = hex_width+seam;
// Disabling the bevel also removes its vertical allowance from the flutes.
active_bevel_height = top_bevel_width==0 ? 0 : top_bevel_height;
dirs = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
angles = [-30,30,90,150,210,270];
key_depth = 6.2;
socket_depth = 6.2;
boss_depth = 14;
boss_inset = 11;
boss_half_width = 8;
key_outline = [[-8,-5],[-2.2,-2.5],[2.2,-2.5],[8,-5],
               [8,5],[2.2,2.5],[-2.2,2.5],[-8,5]];
sculpted = [1,2/3,5/12,19/24,1/8,7/24,0];
function add(u,v) = [u[0]+v[0],u[1]+v[1]];
function same(u,v) = u[0]==v[0] && u[1]==v[1];
function find_coord(c, list, i=0) = i>=len(list) ? -1 : same(c,list[i]) ? i : find_coord(c,list,i+1);
function distance(c) = max(abs(c[0]),abs(c[1]),abs(c[0]+c[1]));
function xy(c) = [pitch*cos(30)*c[0],-pitch*(c[1]+c[0]/2)];
function ring(n) = n==0 ? [[0,0]] :
    let(corners=[[-n,n],[0,n],[n,0],[n,-n],[0,-n],[-n,0]])
    [for(s=[0:5]) for(k=[0:n-1]) add(corners[s],[dirs[s][0]*k,dirs[s][1]*k])];
// Preserve v1's expanding staggered wedge, expressed as axial coordinates.
cascade_all = [for(layer=[0:ceil(sqrt(tile_count))])
    for(col=[0:2*layer]) [col,layer-col]];
bloom_all = [for(n=[0:ceil(sqrt(tile_count))]) each ring(n)];
coords = layout=="custom" ? custom_coordinates :
    layout=="bloom" ? [for(i=[0:tile_count-1]) bloom_all[i]] :
    layout=="ribbon" ? [for(i=[0:tile_count-1]) [floor(i/2),-i]] :
    [for(i=[0:tile_count-1]) cascade_all[i]];
n = len(coords);
function neighbor(i,d) = find_coord(add(coords[i],dirs[d]),coords);
edges = [for(i=[0:n-1]) for(d=[0:5]) if(neighbor(i,d)>i) [i,d,neighbor(i,d)]];
function clamp(v,lo,hi) = min(hi,max(lo,v));
function raw_height(i) = let(p=xy(coords[i]),span=maximum_height-minimum_height)
    height_style=="custom" ? custom_heights[i] :
    height_style=="staircase" ? maximum_height-span*i/max(1,n-1) :
    height_style=="crown" ? maximum_height-span*distance(coords[i])/max(1,max([for(c=coords) distance(c)])) :
    height_style=="tide" ? minimum_height+span*(0.5+0.5*sin(wave_phase+360*(p[0]*cos(flow_angle)+p[1]*sin(flow_angle))/wave_length)) :
    minimum_height+span*sculpted[i%7];
function height(i) = height_steps<=0 || height_style=="custom" ? raw_height(i) :
    clamp(minimum_height+round((raw_height(i)-minimum_height)/height_steps)*height_steps,minimum_height,maximum_height);
heights = [for(i=[0:n-1]) height(i)];
function tile_color(i) = !is_undef(custom_tile_colors) ? custom_tile_colors[i%len(custom_tile_colors)] :
    palette=="chalk" ? [0.83,0.81,0.75] :
    palette=="clay" ? [[0.66,0.36,0.25],[0.77,0.51,0.38],[0.85,0.68,0.52]][i%3] :
    [[0.22,0.34,0.34],[0.36,0.49,0.46],[0.63,0.67,0.59],[0.76,0.73,0.62]][i%4];

module hex2(rad) { circle(r=rad,$fn=6); }
module outer(h) {
    if(top_bevel_width==0) linear_extrude(h) hex2(r);
    else union() {
        linear_extrude(h-active_bevel_height) hex2(r);
        translate([0,0,h-active_bevel_height])
            linear_extrude(active_bevel_height,scale=(a-top_bevel_width)/a) hex2(r);
    }
}

// Local joint coordinates: X crosses the seam; Y runs along the edge.
// Sloped boss backs grow at <=45 degrees when the tile prints face-down.
module boss() {
    hull() {
        translate([a-boss_inset,-boss_half_width,0]) cube([boss_inset,2*boss_half_width,boss_depth]);
        translate([a-wall,-boss_half_width,0]) cube([wall,2*boss_half_width,boss_depth+boss_inset-wall]);
    }
}
module outline(delta=0) { offset(delta=delta) polygon(key_outline); }
module pocket(clearance=joint_clearance) {
    // Constant-clearance cavity for the straight-sided key.
    translate([0,0,-eps]) linear_extrude(socket_depth+eps) outline(clearance);
    if(retaining_screws) for(x=[-5.3,5.3])
        translate([x,0,socket_depth-eps]) cylinder(h=6.2,d=2.6,$fn=24);
}
module butterfly() {
    difference() {
        // Both faces are the same size. 6.2 mm depth matches the pocket,
        // so the seated underside is nominally flush. No taper or lead-in.
        linear_extrude(key_depth) outline();
        if(retaining_screws) for(x=[-5.3,5.3]) {
            translate([x,0,-eps]) cylinder(h=key_depth+2*eps,d=3.4,$fn=24);
            // Recess a nominal 90-degree M3 flat head below the underside.
            translate([x,0,-eps]) cylinder(h=1.6+eps,d1=6.6,d2=3.4,$fn=32);
        }
    }
}
module flute_cuts(h) {
    // 0.45 mm relief leaves >=1.55 mm at the minimum allowed wall.
    for(d=[0:5]) for(y=[-r/5,0,r/5]) rotate([0,0,angles[d]])
        hull() {
            translate([a-eps,y-0.7,24]) cube([1,1.4,max(eps,h-24-active_bevel_height)]);
            translate([a-0.45,y-0.7,24.45]) cube([1.45,1.4,max(eps,h-24.9-active_bevel_height)]);
        }
}
// Recess the ID into the inside face, visible through the open underside.
// Readable in the supplied face-down print orientation. The small underline
// marks the bottom of the numeral. This leaves >=1.4 mm of solid front face
// even at the allowed minimum 2 mm face thickness; default remaining = 1.8 mm.
module tile_number_cut(i,h) {
    translate([0,0,h-face_thickness+0.6]) rotate([180,0,0])
        linear_extrude(0.6+eps) union() {
            text(str(i+1),size=8,font="Arial:style=Bold",halign="center",valign="center",$fn=32);
            translate([-2,-5.5]) square([4,0.6]);
        }
}
module tile(i) {
    h=height(i);
    difference() {
        union() {
            difference() {
                outer(h);
                translate([0,0,-eps]) linear_extrude(h-face_thickness+eps) hex2(r-wall/cos(30));
            }
            for(d=[0:5]) if(neighbor(i,d)>=0) rotate([0,0,angles[d]]) boss();
        }
        for(d=[0:5]) if(neighbor(i,d)>=0) rotate([0,0,angles[d]])
            translate([pitch/2,0,0]) pocket();
        if(surface=="fluted" && h>26+active_bevel_height) flute_cuts(h);
        if(engrave_numbers) tile_number_cut(i,h);
    }
}
module print_tile(i) { translate([0,0,height(i)]) rotate([180,0,0]) tile(i); }
module assembled_keys(drop=0) {
    for(e=edges) let(p=xy(coords[e[0]]),theta=angles[e[1]])
        translate([p[0],p[1],-drop]) rotate([0,0,theta]) translate([pitch/2,0,socket_depth-key_depth]) butterfly();
}
module assembly(spread=0) {
    for(i=[0:n-1]) let(p=xy(coords[i]))
        color(tile_color(i)) translate([p[0]*(1+spread/pitch),p[1]*(1+spread/pitch),0]) tile(i);
    if(show_keys && spread==0) color([0.88,0.49,0.22]) assembled_keys();
    if(show_keys && spread>0) color([0.88,0.49,0.22]) assembled_keys(explosion);
}

// Two blocks have the same seam, pocket, boss floor and print orientation
// as the product. Rows correspond to 0.10 / 0.20 / 0.30 mm clearance.
module coupon_half(side,clearance) {
    difference() {
        translate([side<0 ? -14 : seam/2,-8,0])
            cube([14-seam/2,16,boss_depth]);
        pocket(clearance);
    }
}
module fit_test() {
    for(row=[0:2]) {
        c=0.1+0.1*row;
        for(side=[-1,1]) translate([side*3,row*23,boss_depth]) rotate([180,0,0]) coupon_half(side,c);
        translate([30,row*23,0]) butterfly();
        // Numeral printed separately alongside each row: 1=.10, 2=.20, 3=.30.
        translate([45,row*23-3,0]) linear_extrude(0.6) text(str(row+1),size=6,halign="center");
    }
}
// Two new blocks. Use the new straight 6.2 mm butterfly key for a flush
// test. Push mating faces fully together before inserting the key.
module confirmation() {
    for(side=[-1,1]) translate([side*3,0,boss_depth]) rotate([180,0,0])
        coupon_half(side,joint_clearance);
}
module joint_demo() {
    color(tile_color(0)) coupon_half(-1,joint_clearance);
    color(tile_color(1)) coupon_half(1,joint_clearance);
    color([0.88,0.49,0.22]) translate([0,0,-9]) butterfly();
}

assert(tile_count>=1 && tile_count<=127 && tile_count==floor(tile_count),"Use 1 to 127 whole tiles.");
assert(n>0 && n<=127,"Custom layout needs 1 to 127 tiles.");
assert(len([for(i=[0:n-1]) for(j=[0:n-1]) if(j>i && same(coords[i],coords[j])) 1])==0,"Duplicate custom coordinates.");
assert(hex_width>=44 && hex_width<=120,"Width must be 44 to 120 mm; joint dimensions stay fixed.");
assert(seam==0,"v5 uses touching faces. Leave seam at zero.");
assert(wall>=2 && wall<=4 && face_thickness>=2 && face_thickness<=4,"Walls and face must be 2 to 4 mm.");
assert(top_bevel_width>=0 && top_bevel_width<=2,"Bevel width must be 0 to 2 mm.");
assert(top_bevel_height>=0.2 && top_bevel_height<=2 && top_bevel_height<=face_thickness,
       "Bevel height must be 0.2 to 2 mm and <= face thickness. Set width to zero for a sharp edge.");
assert(minimum_height>=24 && maximum_height>=minimum_height,"Keep heights >=24 mm and max >= min.");
assert(height_style!="custom" || len(custom_heights)==n,"One custom height is required per tile.");
assert(min(heights)>=24,"A height below 24 mm collides with the joint reinforcement.");
assert(joint_clearance>=0.05 && joint_clearance<=0.4,"Joint clearance must be 0.05 to 0.4 mm.");
assert(wave_length>0 && height_steps>=0,"Wave length must be positive; steps cannot be negative.");
assert(tile_number>=1 && tile_number<=n && tile_number==floor(tile_number),"Select an existing whole tile number.");
assert(output!="tile" || (2*r<=bed_x && hex_width<=bed_y && height(tile_number-1)<=bed_z),"Selected tile exceeds the stated printer envelope.");
echo(tile_count=n, key_count=len(edges), heights_mm=heights);
echo(width_mm=max([for(c=coords) xy(c)[0]])-min([for(c=coords) xy(c)[0]])+2*r,
     depth_mm=max([for(c=coords) xy(c)[1]])-min([for(c=coords) xy(c)[1]])+hex_width);
if(output=="tile") print_tile(tile_number-1);
else if(output=="key") butterfly();
else if(output=="keys") { for(k=[0:max(0,len(edges)-1)]) if(k<len(edges)) translate([20*(k%5),14*floor(k/5),0]) butterfly(); }
else if(output=="fit_test") fit_test();
else if(output=="confirmation") confirmation();
else if(output=="joint_demo") joint_demo();
else if(output=="underside") rotate([180,0,0]) assembly();
else if(output=="exploded") assembly(explosion);
else if(output=="print_layout") for(i=[0:n-1]) translate([(i%3)*(2*r+8),-floor(i/3)*(hex_width+8),0]) print_tile(i);
else assembly();
