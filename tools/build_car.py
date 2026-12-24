# Turns the free "Kiri '86" model into the First Look car: rigged hood and trunk, every part named, and the parts it lacked.
# Run: blender -b --python tools/build_car.py      Needs tools/src-assets/kiri86.glb (see CREDITS.md). Writes tools/src-assets/car_raw.glb
# Blender axes: +x is the front of the car, +y is the driver's side (US), +z is up. Units are metres.
import bpy, math, os, sys
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); SRC = HERE + '/src-assets/'
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=SRC + 'kiri86.glb')
K = 4.45 / 170.0423
M = Matrix.Scale(K, 4) @ Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Translation(Vector((3.8136, 0.002, 51.9591)))
obs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in obs:
    m = M @ o.matrix_world; o.parent = None; o.data = o.data.copy(); o.data.transform(m); o.matrix_world = Matrix()
for o in [x for x in bpy.context.scene.objects if x.type != 'MESH']: bpy.data.objects.remove(o)
for o in [x for x in obs if 'badge' in x.name.lower()]: obs.remove(o); bpy.data.objects.remove(o) # no maker names
get = lambda n: [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name.startswith(n)]
def bb(o):
    p = [v.co for v in o.data.vertices]; return Vector([min(q[i] for q in p) for i in range(3)]), Vector([max(q[i] for q in p) for i in range(3)])
mid = lambda o: sum(bb(o), Vector()) / 2
def group(name, objs, pivot=(0, 0, 0)):
    e = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(e); e.location = pivot
    for o in objs: o.data.transform(Matrix.Translation(-Vector(pivot)))
    if len(objs) > 1: # one object per group, so the page draws it in a few calls
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join()
    if objs: objs[0].parent = e; objs[0].name = name + '_mesh'
    return e
def split(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.0004); bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT')
    return list(bpy.context.selected_objects)
near = lambda o, lo, hi: all(lo[i] <= mid(o)[i] <= hi[i] for i in range(3))

# ---- materials for the new parts
def mat(name, rgb, rough=.5, metal=0, alpha=1):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*[(c / 255) ** 2.2 for c in rgb], 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Alpha'].default_value = alpha
    if alpha < 1: m.surface_render_method = 'BLENDED'
    return m
STEEL, CAST, BLACK, RUBBER = mat('n_steel', (178, 182, 186), .32, 1), mat('n_cast', (128, 130, 132), .55, .85), mat('n_black', (24, 25, 27), .45), mat('n_rubber', (18, 18, 19), .82)
YELLOW, RED, BLUE = mat('n_yellow', (244, 190, 22), .42), mat('n_red', (188, 26, 22), .4), mat('n_blue', (28, 92, 190), .4)
MILK, PINK, AMBER, GREEN = mat('n_milky', (232, 230, 214), .35, 0, .42), mat('n_coolant', (62, 190, 120), .2, 0, .9), mat('n_brakefluid', (222, 178, 92), .2, 0, .9), mat('n_washer', (60, 150, 225), .2, 0, .9)
ALU, TANK, PAPER, RUST, PAD = mat('n_alu', (205, 208, 211), .28, 1), mat('n_tank', (46, 48, 51), .6, .4), mat('n_paper', (226, 220, 204), .9), mat('n_rust', (122, 96, 78), .72, .7), mat('n_pad', (58, 54, 50), .9)

def finish(o, m, bevel=0, seg=3, smooth=True):
    o.data.materials.clear(); o.data.materials.append(m)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(35); bpy.ops.object.modifier_apply(modifier='b')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if smooth: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
    return o
def box(c, s, m, r=.008, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c, rotation=rot); o = bpy.context.object; o.scale = s
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return finish(o, m, r)
def cyl(a, b, r, m, r2=None, v=32, bevel=.0025):
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cone_add(vertices=v, radius1=r, radius2=r if r2 is None else r2, depth=d.length, location=(a + b) / 2, rotation=d.to_track_quat('Z', 'Y').to_euler()); return finish(bpy.context.object, m, bevel, 2)
def ring(c, r, t, m, axis='Z', v=40):
    rot = {'Z': (0, 0, 0), 'X': (0, math.pi / 2, 0), 'Y': (math.pi / 2, 0, 0)}[axis]
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=t, major_segments=v, minor_segments=10, location=c, rotation=rot); return finish(bpy.context.object, m)
def tube(pts, r, m, cyclic=False, res=10):
    c = bpy.data.curves.new('t', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 4; c.resolution_u = res; s = c.splines.new('BEZIER'); s.bezier_points.add(len(pts) - 1); s.use_cyclic_u = cyclic
    for p, q in zip(s.bezier_points, pts): p.co = q; p.handle_left_type = p.handle_right_type = 'AUTO'
    o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.convert(target='MESH'); return finish(bpy.context.object, m)
def coil(c, r, h, turns, t, m): return tube([(c[0] + r * math.cos(i * math.pi / 4), c[1] + r * math.sin(i * math.pi / 4), c[2] + h * i / (turns * 8)) for i in range(int(turns * 8) + 1)], t, m, res=3)

# ---- the engine that came with the car, sorted into the parts people ask about
E = split(get('Engine')[0])
def take(lo, hi):
    r = [o for o in E if near(o, lo, hi)]
    for o in r: E.remove(o)
    return r
P = {}
P['battery'] = take((1.60, -.52, .55), (1.88, -.30, .85))
P['airfilter'] = take((1.60, .32, .55), (1.90, .60, .85))
P['brakefluid'] = [o for o in take((1.30, .33, .60), (1.45, .46, .80))]
for o in P['brakefluid']: bpy.data.objects.remove(o)
booster = take((1.20, .25, .60), (1.32, .50, .85))
P['fusebox'] = take((1.33, -.46, .60), (1.63, -.27, .80))
side_box = take((1.20, -.38, .60), (1.34, -.27, .82))
P['engine'] = E
P['brakefluid'] = [box((1.385, .395, .748), (.115, .085, .062), MILK, .012), box((1.385, .395, .735), (.105, .076, .036), AMBER, .01), cyl((1.385, .395, .779), (1.385, .395, .802), .03, BLACK), cyl((1.30, .385, .70), (1.46, .39, .70), .021, CAST), box((1.385, .395, .712), (.05, .04, .02), BLACK, .004)]
P['oilcap'] = [cyl((1.60, -.135, .800), (1.60, -.135, .826), .036, YELLOW, .033), box((1.60, -.135, .831), (.052, .013, .014), YELLOW, .004)]
P['dipstick'] = [cyl((1.752, .205, .44), (1.728, .212, .79), .0055, STEEL, v=12), cyl((1.7285, .212, .782), (1.727, .2125, .806), .010, YELLOW), ring((1.727, .2125, .832), .024, .0058, YELLOW, 'X')]
P['engine'] += [box((1.575, .0, .54), (.27, .50, .17), CAST, .02), box((1.575, .0, .42), (.25, .46, .12), CAST, .02), box((1.575, .0, .335), (.23, .42, .08), TANK, .03)] + [box((1.575, y, .54), (.282, .012, .15), CAST, .004) for y in (-.18, -.09, 0, .09, .18)] + [cyl((1.71, .1, .43), (1.775, .1, .43), .038, BLUE)]
P['coolant'] = [box((1.50, .585, .735), (.17, .10, .15), MILK, .02), box((1.50, .585, .712), (.16, .09, .095), PINK, .018), cyl((1.50, .585, .808), (1.50, .585, .834), .031, BLACK), tube([(1.58, .585, .80), (1.68, .62, .79), (1.84, .55, .76), (1.93, .32, .72)], .0075, RUBBER)]
P['washer'] = [box((1.47, -.575, .72), (.15, .10, .13), MILK, .02), box((1.47, -.575, .70), (.14, .09, .08), GREEN, .018), cyl((1.47, -.575, .782), (1.47, -.575, .806), .033, BLUE)]
rad = [box((1.955, 0, .53), (.034, .60, .34), ALU, .006), box((1.955, 0, .705), (.05, .64, .04), BLACK, .01), box((1.955, 0, .352), (.05, .64, .035), BLACK, .01), cyl((1.955, .20, .722), (1.955, .20, .746), .026, BLACK)]
rad += [box((1.935, -.29 + i * .0145, .53), (.004, .003, .30), STEEL, 0) for i in range(41)]
P['radiator'] = rad + [tube([(1.935, .25, .70), (1.86, .27, .70), (1.80, .28, .66), (1.72, .27, .62)], .02, RUBBER), tube([(1.935, -.24, .37), (1.86, -.24, .37), (1.78, -.2, .42), (1.70, -.19, .46)], .02, RUBBER)]
fan = [ring((1.893, 0, .53), .165, .011, BLACK, 'X', 56), cyl((1.875, 0, .53), (1.91, 0, .53), .045, BLACK), box((1.905, 0, .53), (.012, .02, .32), BLACK, .003), box((1.905, 0, .53), (.012, .32, .02), BLACK, .003)]
for i in range(7):
    a = i * 2 * math.pi / 7; o = box((0, 0, 0), (.007, .055, .115), TANK, .003); o.data.transform(Matrix.Translation((1.89, 0, .53)) @ Matrix.Rotation(a, 4, 'X') @ Matrix.Translation((0, 0, .098)) @ Matrix.Rotation(math.radians(32), 4, 'Z')); fan.append(o)
P['fan'] = fan
pul = [((1.575, .41), .075), ((1.735, .56), .036), ((1.46, .585), .052)]
P['alternator'] = [cyl((1.735, .20, .56), (1.735, .315, .56), .066, ALU), cyl((1.735, .315, .56), (1.735, .333, .56), .045, STEEL)] + [box((1.735 + .067 * math.cos(a), .255, .56 + .067 * math.sin(a)), (.007, .075, .007), CAST, .001, (0, -a, 0)) for a in [i * math.pi / 8 for i in range(16)]]
def belt_path():
    # outer hull around the three pulleys
    pts = [Vector((x + (r + .004) * math.cos(t), z + (r + .004) * math.sin(t))) for (x, z), r in pul for t in [i * math.pi / 12 for i in range(24)]]
    from mathutils.geometry import convex_hull_2d
    return [pts[i] for i in convex_hull_2d(pts)]
import bmesh
h = belt_path(); bm = bmesh.new(); A = [bm.verts.new((p.x, .322, p.y)) for p in h]; B = [bm.verts.new((p.x, .346, p.y)) for p in h]
c0 = sum(h, Vector((0, 0))) / len(h); C = [bm.verts.new((p.x + (p.x - c0.x) * .05, .322, p.y + (p.y - c0.y) * .05)) for p in h]; D = [bm.verts.new((p.x + (p.x - c0.x) * .05, .346, p.y + (p.y - c0.y) * .05)) for p in h]
for i in range(len(h)):
    j = (i + 1) % len(h)
    for q in ((A[i], A[j], B[j], B[i]), (C[j], C[i], D[i], D[j]), (B[i], B[j], D[j], D[i]), (A[j], A[i], C[i], C[j])): bm.faces.new(q)
bm.normal_update(); me = bpy.data.meshes.new('belt'); bm.to_mesh(me); bo = bpy.data.objects.new('belt', me); bpy.context.scene.collection.objects.link(bo)
P['belt'] = [finish(bo, RUBBER)] + [cyl((x, .322, z), (x, .346, z), r, STEEL) for (x, z), r in pul] + [cyl((x, .30, z), (x, .325, z), .016, STEEL) for (x, z), r in pul]
P['starter'] = [cyl((1.40, -.38, .43), (1.40, -.20, .43), .043, STEEL), cyl((1.40, -.35, .505), (1.40, -.24, .505), .026, BLACK), cyl((1.40, -.392, .505), (1.40, -.35, .505), .01, RED)]
P['transmission'] = [cyl((1.575, -.25, .45), (1.575, -.34, .45), .17, CAST, .135, 40, .006), box((1.55, -.43, .44), (.25, .20, .22), CAST, .035), box((1.55, -.43, .315), (.23, .19, .045), TANK, .015)] + [box((1.55, -.43, .44), (.262, .008, .20), CAST, .003), box((1.50, -.43, .44), (.008, .212, .23), CAST, .003), box((1.60, -.43, .44), (.008, .212, .23), CAST, .003)]
cvj = []
for s in (1, -1):
    a = .27 if s > 0 else -.50
    cvj += [cyl((1.38, a, .30), (1.37, .60 * s, .285), .0135, STEEL)] + [cyl((1.37, (.535 + i * .014) * s, .286), (1.37, (.549 + i * .014) * s, .286), .046 - i * .0045, RUBBER, .040 - i * .0045, 28, 0) for i in range(5)]
P['cvjoint'] = cvj
P['steering'] = [cyl((1.17, -.36, .36), (1.17, .36, .36), .026, CAST), cyl((1.17, .36, .36), (1.20, .60, .31), .010, STEEL), cyl((1.17, -.36, .36), (1.20, -.60, .31), .010, STEEL)] + [cyl((1.17, s * .36, .36), (1.172, s * .27, .36), .022, RUBBER, .034) for s in (1, -1)] + [cyl((1.17, .30, .37), (.95, .34, .62), .011, STEEL)]
ex = split(get('Exhausts')[0]); P['catalytic'] = [o for o in ex if near(o, (-.3, -.4, .2), (.15, .4, .31))]; P['exhaust'] = [o for o in ex if o not in P['catalytic']]
P['suspension'] = get('Suspension_front') + get('Suspension_rear')
for x, top in ((1.36, .64), (-1.17, .66)):
    for s in (1, -1): P['suspension'] += [coil((x, .53 * s, .44), .055, top - .47, 4, .0068, STEEL), cyl((x, .53 * s, .30), (x, .53 * s, .52), .026, BLACK), cyl((x, .53 * s, .50), (x, .53 * s, top), .010, STEEL)]
P['fueltank'] = [box((-1.02, .02, .335), (.52, .92, .15), TANK, .045), box((-1.02, .02, .335), (.535, .93, .012), TANK, .004)] + [box((-1.02 + dx, .02, .335), (.03, .94, .16), STEEL, .004) for dx in (-.15, .15)] + [tube([(-1.22, -.38, .38), (-1.42, -.52, .55), (-1.50, -.66, .72), (-1.50, -.74, .80)], .021, TANK)]

# ---- inside the cabin
I = split(get('Interior')[0]); sel = lambda lo, hi: [o for o in I if near(o, lo, hi)]
P['brakepedal'] = sel((.84, .30, .3), (.93, .37, .45)); P['shifter'] = sel((.40, -.02, .34), (.56, .09, .66))
P['brakepedal'] += [box((.948, .335, .465), (.012, .022, .16), BLACK, .003, (0, math.radians(8), 0))] + [box((.872 + i * .009, .335, .345 + i * .0165), (.006, .056, .005), RUBBER, .001, (0, math.radians(-28), 0)) for i in range(5)]
P['steeringwheel'] = get('Steering_wheel'); P['dashboard'] = get('Dashboard')
P['startbutton'] = [cyl((.60, .13, .705), (.578, .13, .708), .021, ALU), cyl((.60, .13, .705), (.573, .13, .709), .0155, RED)]
P['parkingbrake'] = [box((.10, .0, .405), (.24, .05, .05), BLACK, .012), cyl((.04, .0, .425), (.26, .0, .50), .013, BLACK), cyl((.255, .0, .498), (.272, .0, .504), .009, ALU)]
P['obd'] = [box((.66, .50, .56), (.018, .058, .028), BLUE, .004), box((.65, .50, .56), (.006, .046, .015), BLACK, .001)]
P['cabinfilter'] = [box((.80, -.33, .64), (.05, .25, .19), BLACK, .008)] + [box((.774, -.33, .565 + i * .0125), (.008, .225, .0045), PAPER, 0) for i in range(13)]
interior = [o for o in I if o not in P['brakepedal'] + P['shifter']] + get('Seats')
P['trunk'] = [box((-1.75, 0, .585), (.62, 1.0, .018), PAD, .006)]

# ---- wheels: square them up, give each its own centre, and add real brakes behind them
wheels = []
for tag, front in (('FL', 1), ('FR', 1), ('RL', 0), ('RR', 0)):
    o = get('Wheel_' + tag)[0]; side = 1 if tag[1] == 'L' else -1; c = mid(o); best = (9, 0)
    for d in range(-450, 451, 5):
        a = math.radians(d / 10); ys = [math.sin(a) * (v.co.x - c.x) + math.cos(a) * (v.co.y - c.y) for v in o.data.vertices]; best = min(best, (max(ys) - min(ys), a))
    o.data.transform(Matrix.Rotation(best[1], 4, 'Z') @ Matrix.Translation(-c)); q = split(o)
    r = lambda x: (bb(x)[1] - bb(x)[0]).z
    tyre = [x for x in q if r(x) > .5]; lugs = [x for x in q if r(x) < .05]; rim = [x for x in q if x not in tyre + lugs]
    s = side; brake = [cyl((0, -.012 * s, 0), (0, .006 * s, 0), .148, STEEL, v=56), cyl((0, -.03 * s, 0), (0, .03 * s, 0), .062, CAST, v=36), cyl((0, -.045 * s, 0), (0, -.02 * s, 0), .15, CAST, v=48)]
    cal = [box((0, 0, 0), (.062, .072, .12), RED if False else CAST, .012), box((0, .016, 0), (.05, .012, .10), PAD, .003), box((0, -.024, 0), (.05, .012, .10), PAD, .003)]
    for x in cal: x.data.transform(Matrix.Translation((-.125 if front else .125, -.003 * s, .03)))
    g = [group(f'tire_{tag}', tyre), group(f'rim_{tag}', rim), group(f'lugs_{tag}', lugs), group(f'pads_{tag}', brake + cal)]
    w = bpy.data.objects.new('wheel_' + tag, None); bpy.context.scene.collection.objects.link(w); w.location = c
    for x in g: x.parent = w
    print('WHEEL', tag, [round(v, 3) for v in c], 'steer', round(math.degrees(-best[1]), 1)); wheels.append(w)

# ---- outside: body panels, glass, lamps, hood and trunk on their hinges
hood = get('Hood_Bodycolor') + get('Hood_inner'); lo, hi = bb(hood[0]); group('hood', hood, (lo.x, 0, hi.z - .01))
trunk = get('Trunk_door'); lo, hi = bb(trunk[0]); group('trunklid', trunk, (hi.x, 0, hi.z))
lamps = dict(lamp_head='Headlights_glass', lamp_park='Turnsignals_Glass_Front', lamp_turnF='Turnsignals_glass_Bumper', lamp_turnR='Turnsignals_Rear', lamp_brake='Brakelights_glass', lamp_stop='Stoplight_Glass')
for k, n in lamps.items(): group(k, get(n))
body = get('Body_Bodycolor') + get('Bumper_') + get('Fenders_front') + get('Door_F') + get('Door_R') + get('bumper_rear_inner') + get('Fenders_Front')
tree = BVHTree.FromPolygons(*(lambda o: ([v.co for v in o.data.vertices], [p.vertices for p in o.data.polygons]))(get('Body_Bodycolor')[0]))
hit = tree.ray_cast(Vector((-1.50, -2, .80)), Vector((0, 1, 0))); print('GAS', hit[0], hit[1])
gp, gn = hit[0], hit[1].normalized(); q = Matrix.Translation(gp + gn * .0035) @ gn.to_track_quat('Z', 'X').to_matrix().to_4x4()
P['gascap'] = [ring((0, 0, 0), .070, .0032, BLACK, 'Z', 48), cyl((0, 0, -.004), (0, 0, .002), .067, STEEL, v=48, bevel=.001)]
for o in P['gascap']: o.data.transform(q)
P['gascap'][1].data.materials[0] = bpy.data.materials['Bodycolor']
glass = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.data.materials and o.data.materials[0].name.startswith('UCB_GLASS') and not o.parent]
group('glass', glass)
for k, q in P.items(): group('p_' + k, q)
group('interior', interior + [o for o in get('Doorcard')])
group('baybits', booster + side_box)
shell = [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.parent]
print('SHELL', [o.name for o in shell]); group('shell', shell)
for o in bpy.context.scene.objects:
    if o.type == 'MESH': o.data.name = o.name
bpy.ops.export_scene.gltf(filepath=SRC + 'car_raw.glb', export_format='GLB', export_yup=True, export_apply=True, export_materials='EXPORT', export_image_format='AUTO')
print('TRIS', sum(len(o.data.loop_triangles) or sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH'))

# ---- bake the soft shadow it casts on the ground
if '--shadow' in sys.argv:
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.world = bpy.data.worlds.new('s'); sc.world.light_settings.distance = 1.1
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, .001)); g = bpy.context.object; g.scale = (6.4, 3.6, 1); bpy.ops.object.transform_apply(scale=True)
    im = bpy.data.images.new('shadow', 512, 288); m = bpy.data.materials.new('g'); m.use_nodes = True; n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n; g.data.materials.append(m)
    bpy.ops.object.select_all(action='DESELECT'); g.select_set(True); bpy.context.view_layer.objects.active = g; bpy.ops.object.bake(type='AO', margin=0)
    im.filepath_raw = SRC + 'shadow.png'; im.file_format = 'PNG'; im.save(); print('SHADOW ok')

# ---- look at it
if '--look' in sys.argv:
    S = sys.argv[-1]; sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.75, .82, .95, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1
    bpy.ops.object.camera_add(); cam = bpy.context.object; sc.camera = cam; cam.data.lens = 38; sc.render.engine = 'CYCLES'; sc.cycles.samples = 14; sc.cycles.use_denoising = True; sc.render.resolution_x = 800; sc.render.resolution_y = 560
    def shot(t, d, n): cam.location = Vector(t) + Vector(d); cam.rotation_euler = (-Vector(d)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = S + n; bpy.ops.render.render(write_still=True)
    H = bpy.data.objects['hood']; H.rotation_euler.y = -1.0
    shot((1.55, 0, .7), (.75, .25, 1.0), 'v1.png')
    for n in ('shell', 'hood', 'glass', 'interior', 'trunklid', *lamps): 
        for c in bpy.data.objects[n].children: c.hide_render = True
    shot((0, 0, .5), (2.6, 2.9, 1.6), 'v2.png'); shot((1.5, 0, .5), (1.0, 1.1, .5), 'v3.png')
    for n in ('interior',):
        for c in bpy.data.objects[n].children: c.hide_render = False
    shot((.5, .2, .65), (-1.0, .15, .75), 'v4.png')
