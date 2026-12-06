// Dragones cromáticos, demonios y diablos. Estadísticas: SRD 5.1 (CC BY 4.0), traducción propia.
// Descripción, comportamiento, hábitat y botín: textos originales de La Cripta.
'use strict';

const ab = (a) => { const [fue, des, con, int, sab, car] = a; return { fue, des, con, int, sab, car }; };
const d = (dice, type) => ({ dice, type });
const hit = (name, bonus, reach, dmg, text = '', kind = 'melee') => ({ name, attack: { kind, bonus, reach: `${reach} pies`, target: 'un objetivo' }, damage: dmg, text });
const t = (name, text, extra = {}) => ({ name, text, ...extra });
const area = (name, intro, ability, dc, dice, type, recharge = '5-6') =>
  t(name, `${intro} Cada criatura en el área hace una salvación de ${{ des: 'Destreza', con: 'Constitución' }[ability]} CD ${dc}: recibe ${dice} de daño de ${type} si falla, o la mitad si la supera.`,
    { recharge, save: { ability, dc, half: true }, damage: [d(dice, type)] });

const COLORS = {
  negro: { n: 'negro', align: 'caótico malvado', el: 'ácido', imm: 'ácido', shape: 'una línea de', len: [15, 30, 60, 90], w: [5, 5, 5, 10], ab: 'des', move: ['swim'], hab: ['pantano'],
    desc: 'Cruel y rencoroso, anida en ciénagas y ruinas medio hundidas.', beh: 'Embosca desde el agua y disfruta la agonía de sus presas.' },
  azul: { n: 'azul', align: 'legal malvado', el: 'relámpago', imm: 'relámpago', shape: 'una línea de', len: [30, 60, 90, 120], w: [5, 5, 5, 10], ab: 'des', move: ['burrow'], hab: ['desierto'],
    desc: 'Vanidoso y calculador, gobierna los desiertos bajo tormentas secas.', beh: 'Se entierra en la arena y ataca desde lejos antes de acercarse.' },
  verde: { n: 'verde', align: 'legal malvado', el: 'veneno', imm: 'veneno', shape: 'un cono de', len: [15, 30, 60, 90], ab: 'con', move: ['swim'], hab: ['bosque'],
    desc: 'Mentiroso paciente que se adueña de bosques viejos.', beh: 'Negocia, manipula y recién ataca cuando tiene ventaja.' },
  rojo: { n: 'rojo', align: 'caótico malvado', el: 'fuego', imm: 'fuego', shape: 'un cono de', len: [15, 30, 60, 90], ab: 'des', move: ['climb'], hab: ['montana'],
    desc: 'Codicioso y soberbio, hace su guarida entre rocas calientes.', beh: 'Arrasa con fuego y persigue sin descanso a quien le roba.' },
  blanco: { n: 'blanco', align: 'caótico malvado', el: 'frío', imm: 'frío', shape: 'un cono de', len: [15, 30, 60, 90], ab: 'con', move: ['burrow', 'swim'], hab: ['artico'],
    desc: 'Salvaje y de memoria implacable, caza en los hielos.', beh: 'Ataca de golpe, congela y arrastra a la presa a su despensa.' }
};
const AGES = [['Cría de dragón', '', 'Mediano'], ['Dragón', ' joven', 'Grande'], ['Dragón', ' adulto', 'Enorme'], ['Dragón', ' anciano', 'Gargantuesco']];
// color: por edad [CA, PG, dados, [FUE..CAR], [des,con,sab,car], percepción, sigilo, VD, atq, mordisco extra, aliento CD, aliento daño, presencia CD, excavar, volar, nadar/trepar]
const DRAGONS = {
  negro: [[17,33,'6d8+6',[15,14,13,10,11,13],[4,3,2,3],4,4,'2',4,'1d4',11,'5d8',0,0,60],[18,127,'15d10+45',[19,14,17,12,11,15],[5,6,3,5],6,5,'7',7,'1d8',14,'11d8',0,0,80],[19,195,'17d12+85',[23,14,21,14,13,17],[7,10,6,8],11,7,'14',11,'1d8',18,'12d8',16,0,80],[22,367,'21d20+147',[27,14,25,16,15,19],[9,14,9,11],16,9,'21',15,'2d8',22,'15d8',19,0,80]],
  azul: [[17,52,'8d8+16',[17,10,15,12,11,15],[2,4,2,4],4,2,'3',5,'1d6',12,'4d10',0,15,60],[18,152,'16d10+64',[21,10,19,14,13,17],[4,8,5,7],9,4,'9',9,'1d10',16,'10d10',0,20,80],[19,225,'18d12+108',[25,10,23,16,15,19],[5,11,7,9],12,5,'16',12,'1d10',19,'12d10',17,30,80],[22,481,'26d20+208',[29,10,27,18,17,21],[7,15,10,12],17,7,'23',16,'2d10',23,'16d10',20,40,80]],
  verde: [[17,38,'7d8+7',[15,12,13,14,11,13],[3,3,2,3],4,3,'2',4,'1d6',11,'6d6',0,0,60],null,[19,207,'18d12+90',[23,12,21,18,15,17],[6,10,7,8],12,6,'15',11,'2d6',18,'16d6',16,0,80],[21,385,'22d20+154',[27,12,25,20,17,19],[8,14,10,11],17,8,'22',15,'3d6',22,'22d6',19,0,80]],
  rojo: [[17,75,'10d8+30',[19,10,17,12,11,15],[2,5,2,4],4,2,'4',6,'1d6',13,'7d6',0,0,60],[18,178,'17d10+85',[23,10,21,14,11,19],[4,9,4,8],8,4,'10',10,'1d6',17,'16d6',0,0,80],null,[22,546,'28d20+252',[30,10,29,18,15,23],[7,16,9,13],16,7,'24',17,'4d6',24,'26d6',21,0,80]],
  blanco: [[16,32,'5d8+10',[14,10,14,5,10,11],[2,4,2,2],4,2,'2',4,'1d4',12,'5d8',0,15,60],[17,133,'14d10+56',[18,10,18,6,11,12],[3,7,3,4],6,3,'6',7,'1d8',15,'10d8',0,20,80],[18,200,'16d12+96',[22,10,22,8,12,12],[5,11,6,6],11,5,'13',11,'1d8',19,'12d8',14,30,80],[20,333,'18d20+144',[26,10,26,10,13,14],[6,14,7,8],13,6,'20',14,'2d8',22,'16d8',16,40,80]]
};

const out = {};
for (const [color, ages] of Object.entries(DRAGONS)) {
  const c = COLORS[color];
  ages.forEach((row, i) => {
    if (!row) return; // ya está en el bestiario base
    const [ac, hp, hpDice, a, sv, per, sig, cr, atk, extra, bdc, bdice, fear, burrow, fly] = row;
    const [pre, suf, size] = AGES[i];
    const mod = Math.floor((a[0] - 10) / 2);
    const bite = [d(`${i ? 2 : 1}d10+${mod}`, 'perforante'), d(extra, c.el)];
    const speed = { walk: i ? 40 : 30, fly };
    if (burrow) speed.burrow = burrow;
    if (c.move.includes('swim')) speed.swim = i ? 40 : 30;
    if (c.move.includes('climb')) speed.climb = speed.walk;
    const actions = [];
    if (i) actions.push(t('Ataque múltiple', `${i > 1 ? 'Puede usar Presencia aterradora y después hace' : 'Hace'} tres ataques: uno con el mordisco y dos con las garras.`));
    actions.push(hit('Mordisco', atk, [5, 10, 10, 15][i], bite));
    if (i) actions.push(hit('Garra', atk, i === 3 ? 10 : 5, [d(`2d6+${mod}`, 'cortante')]));
    if (i > 1) actions.push(hit('Cola', atk, i === 3 ? 20 : 15, [d(`2d8+${mod}`, 'contundente')]));
    if (fear) actions.push(t('Presencia aterradora', `Cada criatura que el dragón elija, a 120 pies o menos y consciente de él, hace una salvación de Sabiduría CD ${fear} o queda asustada durante 1 minuto. Repite la salvación al final de cada uno de sus turnos.`, { save: { ability: 'sab', dc: fear } }));
    actions.push(area(`Aliento de ${c.el}`, `Exhala ${c.shape} ${c.len[i]} pies${c.w ? ` y ${c.w[i]} de ancho` : ''}.`, c.ab, bdc, bdice, c.el));
    const cre = {
      name: `${pre} ${c.n}${suf}`, size, type: 'dragón', alignment: c.align, ac, acNote: 'armadura natural', hp, hpDice, speed, abilities: ab(a),
      saves: { des: sv[0], con: sv[1], sab: sv[2], car: sv[3] }, skills: { percepcion: per, sigilo: sig }, immune: [c.imm],
      senses: `vista ciega ${[10, 30, 60, 60][i]} pies, visión en la oscuridad ${i ? 120 : 60} pies`, passive: 10 + per,
      languages: i ? 'común, dracónico' : 'dracónico', cr, actions,
      description: c.desc, behavior: c.beh, habitat: c.hab,
      loot: ['Algunas monedas y baratijas juntadas en el nido.', 'Un tesoro joven: bolsas de monedas y alguna gema.', 'Tesoro de guarida: miles de monedas y varios objetos mágicos.', 'Un tesoro de siglos: montañas de monedas, obras de arte y reliquias.'][i]
    };
    if (c.el === 'veneno') cre.conditionImmune = ['envenenado'];
    const traits = [];
    if (c.move.includes('swim') && color !== 'blanco') traits.push(t('Anfibio', 'Puede respirar aire y agua.'));
    if (color === 'blanco' && i) traits.push(t('Caminar sobre hielo', 'Se mueve y trepa por superficies heladas sin pruebas, y el hielo o la nieve no le son terreno difícil.'));
    if (i > 1) traits.push(t('Resistencia legendaria', 'Si falla una tirada de salvación, puede elegir superarla.', { uses: '3/día' }));
    if (traits.length) cre.traits = traits;
    if (i > 1) cre.legendary = {
      count: 3, intro: 'Puede hacer 3 acciones legendarias, una por vez y al final del turno de otra criatura. Las recupera al comienzo de su turno.',
      actions: [t('Detectar', 'Hace una prueba de Sabiduría (Percepción).', { cost: 1 }), t('Ataque con la cola', 'Hace un ataque con la cola.', { cost: 1 }),
        t('Ataque con las alas', `Cada criatura a ${i === 3 ? 15 : 10} pies o menos hace una salvación de Destreza CD ${atk + 8} o recibe daño y queda derribada. Después puede volar hasta la mitad de su velocidad de vuelo.`, { cost: 2, save: { ability: 'des', dc: atk + 8 }, damage: [d(`2d6+${mod}`, 'contundente')] })]
    };
    out[`dragon_${color}_${i}`] = cre;
  });
}

const SILVER = 'contundente, perforante y cortante de ataques no mágicos que no sean de plata';
const MAGIC = t('Resistencia mágica', 'Tiene ventaja en las salvaciones contra conjuros y otros efectos mágicos.');
const KIN = {
  demon: { type: 'infernal', subtype: 'demonio', alignment: 'caótico malvado', resist: ['frío', 'fuego', 'relámpago'], immune: ['veneno'], conditionImmune: ['envenenado'], languages: 'abisal', habitat: ['planar', 'mazmorra'], loot: 'Restos humeantes y algún trofeo arrancado a sus víctimas.' },
  devil: { type: 'infernal', subtype: 'diablo', alignment: 'legal malvado', resist: ['frío', SILVER], immune: ['fuego', 'veneno'], conditionImmune: ['envenenado'], languages: 'infernal', habitat: ['planar'], loot: 'Un contrato sellado y monedas de acuñación infernal.' }
};
// [clave, familia, nombre, tamaño, CA, PG, dados, caminar, volar, atributos, VD, salvaciones, nº ataques(texto), ataques, extras, descripción, comportamiento]
const FIENDS = [
  ['dretch','demon','Dretch','Pequeño',11,18,'4d6+4',20,0,[11,11,12,5,8,3],'1/4',{},'Hace dos ataques: mordisco y garras.',[['Mordisco',2,5,'1d6','perforante'],['Garras',2,5,'2d4','cortante']],[area('Nube fétida','Suelta un gas en un radio de 10 pies.','con',11,'2d4','veneno','1/día')],'El peldaño más bajo del Abismo: hinchado y llorón.','Ataca en montón y huye si queda solo.'],
  ['quasit','demon','Quasit','Diminuto',13,7,'3d4',40,0,[5,17,10,7,10,10],'1',{},'',[['Garras',4,5,'1d4+3','perforante','2d4','veneno']],[MAGIC],'Un demonio diminuto que sirve de espía a brujos.','Se vuelve invisible y evita el combate directo.'],
  ['diablillo_imp','devil','Imp','Diminuto',13,10,'3d4+3',20,40,[6,17,13,11,12,14],'1',{},'',[['Aguijón',5,5,'1d4+3','perforante','3d6','veneno']],[MAGIC],'Sirviente astuto que susurra consejos envenenados.','Espía invisible, pica y se aleja volando.'],
  ['vrock','demon','Vrock','Grande',15,104,'11d10+44',40,60,[17,15,18,8,13,8],'6',{des:5,sab:4,car:2},'Hace dos ataques: pico y espolones.',[['Pico',6,5,'2d6+3','perforante'],['Espolones',6,5,'2d10+3','cortante']],[MAGIC],'Demonio con forma de buitre que apesta a carroña.','Se lanza sobre los grupos y chilla para aturdirlos.'],
  ['hezrou','demon','Hezrou','Grande',16,136,'13d10+65',30,0,[19,17,20,5,12,13],'8',{fue:7,con:8,sab:4},'Hace tres ataques: un mordisco y dos garras.',[['Mordisco',7,5,'2d10+4','perforante'],['Garra',7,5,'2d6+4','cortante']],[MAGIC,t('Hedor','Quien empiece su turno a 10 pies o menos hace una salvación de Constitución CD 14 o queda envenenado hasta su próximo turno.')],'Un sapo demoníaco rodeado de una peste insoportable.','Se mete en medio del grupo y traga lo que puede.'],
  ['glabrezu','demon','Glabrezu','Grande',17,157,'15d10+75',40,0,[20,15,21,19,17,16],'9',{fue:9,con:9,sab:7,car:7},'Hace cuatro ataques: dos pinzas y dos puños.',[['Pinza',9,10,'2d10+5','contundente'],['Puño',9,5,'2d4+2','contundente']],[MAGIC],'Tentador de cuatro brazos que ofrece poder a cambio de ruina.','Primero ofrece un trato; si lo rechazan, aplasta.'],
  ['nalfeshnee','demon','Nalfeshnee','Grande',18,184,'16d10+96',20,30,[21,10,22,19,12,15],'13',{con:11,int:9,sab:6,car:7},'Hace tres ataques: un mordisco y dos garras.',[['Mordisco',10,5,'5d10+5','perforante'],['Garra',10,10,'3d6+5','cortante']],[MAGIC],'Un juez grotesco del Abismo, mitad jabalí y mitad simio.','Desprecia a los débiles y va por quien más lo desafía.'],
  ['marilith','demon','Marilith','Grande',18,189,'18d10+90',40,0,[18,20,20,18,16,20],'16',{fue:9,con:10,sab:8,car:10},'Hace siete ataques: seis con espadas largas y uno con la cola.',[['Espada larga',9,5,'2d8+4','cortante'],['Cola',9,10,'2d10+4','contundente']],[MAGIC,t('Armas mágicas','Sus ataques con armas son mágicos.')],'General demoníaca de seis brazos y cuerpo de serpiente.','Dirige la batalla y atrapa con la cola al mejor guerrero.'],
  ['balor','demon','Balor','Enorme',19,262,'21d12+126',40,80,[26,15,22,20,16,22],'19',{fue:14,con:12,sab:9,car:12},'Hace dos ataques: espada larga y látigo.',[['Espada larga',14,10,'3d8+8','cortante','3d8','relámpago'],['Látigo',14,30,'2d6+8','cortante','3d6','fuego']],[MAGIC,t('Estertor de muerte','Al morir explota: cada criatura a 30 pies o menos hace una salvación de Destreza CD 20 y recibe 70 (20d6) de fuego, o la mitad si la supera.')],'Señor de fuego y sombra, lo peor que puede salir del Abismo.','Pelea de frente, arrastra con el látigo y no retrocede.'],
  ['lemur','devil','Lémur','Mediano',7,13,'3d8',15,0,[10,5,11,1,11,3],'0',{},'',[['Puño',3,5,'1d4','contundente']],[],'Masa informe hecha de un alma condenada.','Avanza sin pensar hasta que lo destruyen.'],
  ['diabloBarbado','devil','Diablo barbado','Mediano',13,52,'8d8+16',30,0,[16,15,15,9,11,11],'3',{fue:5,con:4,sab:2},'Hace dos ataques: barba y guja.',[['Barba',5,5,'1d8+2','perforante'],['Guja',5,10,'1d10+3','cortante']],[MAGIC],'Soldado de choque de las legiones infernales.','Mantiene la línea y protege a sus superiores.'],
  ['diabloPuas','devil','Diablo punzante','Mediano',15,110,'13d8+52',30,0,[16,17,18,12,14,14],'5',{fue:6,con:7,sab:5,car:5},'Hace tres ataques: dos garras y la cola.',[['Garra',6,5,'1d6+3','perforante'],['Cola',6,5,'2d6+3','perforante'],['Lanzar llama',5,150,'3d6','fuego']],[MAGIC,t('Piel de púas','Al comienzo de su turno inflige 5 (1d10) de daño perforante a quien lo tenga agarrado.')],'Carcelero cubierto de espinas.','Vigila tesoros y castiga al que se acerca.'],
  ['diabloOseo','devil','Diablo óseo','Grande',19,142,'15d10+60',40,40,[18,16,18,13,14,16],'9',{int:5,sab:6,car:7},'Hace tres ataques: dos garras y el aguijón.',[['Garra',8,10,'1d8+4','cortante'],['Aguijón',8,10,'2d8+4','perforante','5d6','veneno']],[MAGIC],'Capataz esquelético con cola de escorpión.','Hostiga desde el aire y envenena al más fuerte.'],
  ['diabloCornudo','devil','Diablo astado','Grande',18,178,'17d10+85',20,60,[22,17,21,12,16,17],'11',{fue:10,des:7,sab:7,car:7},'Hace tres ataques: dos con la horca y uno con la cola.',[['Horca',10,10,'2d8+6','perforante'],['Cola',10,10,'1d8+6','perforante'],['Lanzar llama',7,150,'4d6','fuego']],[MAGIC],'Guerrero alado de cuernos enormes.','Obedece a regañadientes y arrasa desde arriba.'],
  ['erinia','devil','Erinia','Mediano',18,153,'18d8+72',30,60,[18,16,18,14,14,18],'12',{des:7,con:8,sab:6,car:8},'Hace tres ataques.',[['Espada larga',8,5,'1d8+4','cortante','3d8','veneno'],['Arco largo',7,150,'1d8+3','perforante','3d8','veneno']],[MAGIC],'Verdugo alada que caza a quienes rompen un pacto.','Elige un culpable y no lo suelta.'],
  ['diabloHielo','devil','Diablo de hielo','Grande',18,180,'19d10+76',40,0,[21,14,18,18,15,18],'14',{des:7,con:9,sab:7,car:9},'Hace tres ataques: mordisco, garras y cola.',[['Mordisco',10,5,'2d6+5','perforante','3d6','frío'],['Garras',10,5,'2d4+5','cortante','3d6','frío'],['Cola',10,10,'2d6+5','contundente','3d6','frío']],[MAGIC],'Estratega insectoide de los círculos helados.','Divide al grupo con muros de hielo y remata a los aislados.'],
  ['senorFoso','devil','Señor del foso','Grande',19,300,'24d10+168',30,60,[26,14,24,22,18,24],'20',{des:8,con:13,sab:10},'Hace cuatro ataques: mordisco, garra, maza y cola.',[['Mordisco',14,5,'4d6+8','perforante'],['Garra',14,10,'2d8+8','cortante'],['Maza',14,10,'2d6+8','contundente','6d6','fuego'],['Cola',14,10,'3d10+8','contundente']],[MAGIC,t('Aura de miedo','Los enemigos que empiecen su turno a 20 pies o menos hacen una salvación de Sabiduría CD 21 o quedan asustados hasta su próximo turno.')],'La máxima autoridad infernal: frío, formal y despiadado.','Calcula cada turno y ofrece un pacto antes de ejecutar.']
];
for (const [key, fam, name, size, ac, hp, hpDice, walk, fly, a, cr, saves, multi, attacks, extras, description, behavior] of FIENDS) {
  const { habitat, loot, ...kin } = KIN[fam];
  const actions = attacks.map(([n, b, r, dice, type, d2, t2]) => hit(n, b, r, d2 ? [d(dice, type), d(d2, t2)] : [d(dice, type)], '', r > 30 ? 'ranged' : 'melee'));
  if (multi) actions.unshift(t('Ataque múltiple', multi));
  actions.push(...extras.filter((e) => e.recharge));
  const traits = extras.filter((e) => !e.recharge);
  const sab = Math.floor((a[4] - 10) / 2);
  out[key] = { name, size, ...kin, ac, hp, hpDice, speed: fly ? { walk, fly } : { walk }, abilities: ab(a), saves, senses: 'visión en la oscuridad 120 pies', passive: 10 + sab,
    cr, ...(traits.length ? { traits } : {}), actions, description, behavior, habitat, loot };
}

module.exports = out;
