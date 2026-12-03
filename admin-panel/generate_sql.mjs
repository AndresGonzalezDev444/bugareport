import { writeFileSync } from 'fs';

const USER_ID = '31a0d0ab-2666-422b-aaf1-87558d49fe22';

const PHOTOS = {
  hueco_via: 'https://images.unsplash.com/photo-1515162305285-0293e4767cc2?w=800',
  servicios_publicos: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=800',
  aseo_parques: 'https://images.unsplash.com/photo-1569702826695-6f0bdd40dce3?w=800',
  comunitario: 'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=800',
};

const REPORTS = [
  { category: 'hueco_via',         severity: 'critico', status: 'pendiente',  quadrant: 'Q-01', lat: 3.9024, lon: -76.3011, title: 'Hueco profundo en carrera 15', description: 'Hueco de gran tamano en la carrera 15 con calle 10, representa peligro para motos y ciclistas.' },
  { category: 'servicios_publicos', severity: 'alta',    status: 'en_proceso', quadrant: 'Q-01', lat: 3.9005, lon: -76.3025, title: 'Fuga de agua en tuberia principal', description: 'Fuga visible en tuberia de acueducto frente al parque de los Fundadores, lleva mas de 48 horas.' },
  { category: 'aseo_parques',       severity: 'media',   status: 'resuelto',   quadrant: 'Q-01', lat: 3.9012, lon: -76.3019, title: 'Basura acumulada en parque central', description: 'Acumulacion de residuos solidos en el parque central del cuadrante norte, malos olores.' },
  { category: 'hueco_via',         severity: 'alta',    status: 'en_proceso', quadrant: 'Q-02', lat: 3.9032, lon: -76.2998, title: 'Via deteriorada avenida Circunvalar', description: 'Tramo de 20 metros con multiples huecos en la avenida Circunvalar, peligro vial.' },
  { category: 'aseo_parques',       severity: 'media',   status: 'pendiente',  quadrant: 'Q-02', lat: 3.9029, lon: -76.3002, title: 'Luminaria apagada en parque barrio Versalles', description: 'Dos luminarias sin funcionamiento en el parque de Versalles, inseguridad nocturna.' },
  { category: 'servicios_publicos', severity: 'critico', status: 'en_proceso', quadrant: 'Q-03', lat: 3.8956, lon: -76.3089, title: 'Colector de aguas negras obstruido', description: 'Colector taponado en la calle 12 con carrera 8, desbordamiento de aguas residuales.' },
  { category: 'hueco_via',         severity: 'alta',    status: 'pendiente',  quadrant: 'Q-03', lat: 3.8963, lon: -76.3078, title: 'Pavimento hundido calle 12', description: 'Hundimiento de pavimento en la calle 12 cerca al terminal de transportes, riesgo de accidente.' },
  { category: 'comunitario',        severity: 'baja',    status: 'resuelto',   quadrant: 'Q-03', lat: 3.8970, lon: -76.3095, title: 'Juegos infantiles en mal estado', description: 'Juegos infantiles con estructura oxidades y peligrosas en parque barrio Boyaca.' },
  { category: 'aseo_parques',       severity: 'alta',    status: 'pendiente',  quadrant: 'Q-04', lat: 3.9067, lon: -76.2934, title: 'Zona verde con residuos peligrosos', description: 'Escombros y residuos de construccion depositados ilegalmente en zona verde barrio La Camelia.' },
  { category: 'servicios_publicos', severity: 'media',   status: 'en_proceso', quadrant: 'Q-04', lat: 3.9072, lon: -76.2945, title: 'Poste electrico inclinado', description: 'Poste de alumbrado publico inclinado peligrosamente en la carrera 20 con calle 18.' },
  { category: 'hueco_via',         severity: 'media',   status: 'resuelto',   quadrant: 'Q-05', lat: 3.8923, lon: -76.3123, title: 'Bache en via hacia Guadalajara', description: 'Bache de tamano mediano en la via principal hacia el barrio Guadalajara de Buga.' },
  { category: 'aseo_parques',       severity: 'baja',    status: 'en_proceso', quadrant: 'Q-05', lat: 3.8930, lon: -76.3130, title: 'Falta mantenimiento jardineria parque', description: 'Jardineria sin mantenimiento en parque sector sur, maleza alta y arboles sin poda.' },
  { category: 'servicios_publicos', severity: 'critico', status: 'resuelto',   quadrant: 'Q-06', lat: 3.8867, lon: -76.2945, title: 'Sin agua potable barrio El Jardin', description: 'Interrupcion del suministro de agua potable en barrio El Jardin por mas de 72 horas.' },
  { category: 'hueco_via',         severity: 'alta',    status: 'en_proceso', quadrant: 'Q-06', lat: 3.8875, lon: -76.2958, title: 'Carretera destrozada despues de lluvias', description: 'Multiples huecos y erosion en via del barrio El Jardin tras ultimas lluvias.' },
  { category: 'hueco_via',         severity: 'critico', status: 'pendiente',  quadrant: 'Q-07', lat: 3.9089, lon: -76.3089, title: 'Hundimiento critico avenida El Ferrocarril', description: 'Hundimiento severo en avenida El Ferrocarril, zona peligrosa para vehiculos pesados.' },
  { category: 'servicios_publicos', severity: 'media',   status: 'en_proceso', quadrant: 'Q-07', lat: 3.9095, lon: -76.3078, title: 'Contador de agua danado', description: 'Contador de agua danado en sector norte, lecturas erradas y posible fuga interna.' },
  { category: 'comunitario',        severity: 'media',   status: 'pendiente',  quadrant: 'Q-08', lat: 3.9134, lon: -76.3012, title: 'Anden deteriorado barrio Bolivar', description: 'Andenes en muy mal estado en carrera 5 barrio Bolivar, peligro para adultos mayores.' },
  { category: 'aseo_parques',       severity: 'alta',    status: 'en_proceso', quadrant: 'Q-08', lat: 3.9140, lon: -76.3005, title: 'Caneca de basura desbordada', description: 'Canecas de basura sin recoleccion en parque barrio Bolivar, vectores de enfermedades.' },
  { category: 'hueco_via',         severity: 'media',   status: 'pendiente',  quadrant: 'Q-09', lat: 3.9050, lon: -76.2912, title: 'Via en tierra sin pavimentar', description: 'Tramo sin pavimento en carrera 28 que genera polvo y barro para los vecinos.' },
  { category: 'servicios_publicos', severity: 'baja',    status: 'resuelto',   quadrant: 'Q-09', lat: 3.9044, lon: -76.2925, title: 'Alumbrado publico intermitente', description: 'Luminarias con falla intermitente en sector industrial nororiental.' },
  { category: 'aseo_parques',       severity: 'media',   status: 'resuelto',   quadrant: 'Q-10', lat: 3.8978, lon: -76.3045, title: 'Grafiti en monumentos historicos', description: 'Grafitis en el monumento a Francisco de Paula Santander y muros coloniales del centro.' },
  { category: 'comunitario',        severity: 'alta',    status: 'en_proceso', quadrant: 'Q-10', lat: 3.8984, lon: -76.3038, title: 'Invasion de espacio publico', description: 'Vendedores informales invaden andenes del centro historico impidiendo paso de peatones.' },
  { category: 'hueco_via',         severity: 'baja',    status: 'pendiente',  quadrant: 'Q-11', lat: 3.9115, lon: -76.2978, title: 'Senalizacion vial borrada', description: 'Senalizacion horizontal borrada en cruce de la carrera 14 con calle 25, riesgo de accidente.' },
  { category: 'servicios_publicos', severity: 'alta',    status: 'en_proceso', quadrant: 'Q-11', lat: 3.9120, lon: -76.2985, title: 'Transformador electrico danado', description: 'Transformador de energia electrica con falla en sector residencial Q-11, cortes frecuentes.' },
  { category: 'comunitario',        severity: 'media',   status: 'resuelto',   quadrant: 'Q-12', lat: 3.8845, lon: -76.3067, title: 'Puente peatonal sin barandas', description: 'Puente peatonal sobre acequia en barrio sur sin barandas de seguridad, peligro para ninos.' },
  { category: 'aseo_parques',       severity: 'baja',    status: 'pendiente',  quadrant: 'Q-12', lat: 3.8850, lon: -76.3072, title: 'Poda de arboles urgente', description: 'Arboles con ramas que tocan cables electricos en zona residencial sur, riesgo electrico.' },
];

const ADDRESSES = {
  'Q-01': 'Carrera 15 con Calle 10, Centro, Guadalajara de Buga',
  'Q-02': 'Avenida Circunvalar con Carrera 20, Versalles, Guadalajara de Buga',
  'Q-03': 'Calle 12 con Carrera 8, Sector Terminal, Guadalajara de Buga',
  'Q-04': 'Carrera 20 con Calle 18, La Camelia, Guadalajara de Buga',
  'Q-05': 'Via principal barrio Guadalajara, Sector Sur, Guadalajara de Buga',
  'Q-06': 'Carrera 5 con Calle 3, Barrio El Jardin, Guadalajara de Buga',
  'Q-07': 'Avenida El Ferrocarril, Sector Norte, Guadalajara de Buga',
  'Q-08': 'Carrera 5 con Calle 35, Barrio Bolivar, Guadalajara de Buga',
  'Q-09': 'Carrera 28, Sector Industrial Nororiental, Guadalajara de Buga',
  'Q-10': 'Calle del Comercio, Centro Historico, Guadalajara de Buga',
  'Q-11': 'Carrera 14 con Calle 25, Sector Nororiental, Guadalajara de Buga',
  'Q-12': 'Via a la Acequia, Barrio Sur, Guadalajara de Buga',
};

function esc(s) {
  return s ? s.replace(/'/g, "''") : '';
}

function randomDate() {
  const now = Date.now();
  const msBack = Math.floor(Math.random() * 30 * 24 * 60 * 60 * 1000);
  return new Date(now - msBack).toISOString();
}

let sql = `-- BugaReport: 26 reportes de prueba para Guadalajara de Buga
-- Ejecutar en Supabase SQL Editor: https://supabase.com/dashboard/project/btojaigpghwwgegtxqnu/sql/new

INSERT INTO incidents (user_id, category, severity, title, description, latitude, longitude, photo_url, status, quadrant, address, created_at, updated_at)
VALUES\n`;

const rows = REPORTS.map((r) => {
  const photo = PHOTOS[r.category];
  const address = ADDRESSES[r.quadrant];
  const created = randomDate();
  return `  ('${USER_ID}', '${r.category}', '${r.severity}', '${esc(r.title)}', '${esc(r.description)}', ${r.lat}, ${r.lon}, '${photo}', '${r.status}', '${r.quadrant}', '${esc(address)}', '${created}', '${created}')`;
});

sql += rows.join(',\n') + ';\n';

writeFileSync('seed_buga.sql', sql, 'utf8');
console.log('seed_buga.sql generado con ' + REPORTS.length + ' reportes.');
