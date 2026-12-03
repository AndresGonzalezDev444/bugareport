// seed_reportes.mjs
// Script de seeding: inserta 25 reportes de prueba reales para Guadalajara de Buga
// Ejecutar: node seed_reportes.mjs

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL     = 'https://btojaigpghwwgegtxqnu.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ0b2phaWdwZ2h3d2dlZ3R4cW51Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA4MjY3MTMsImV4cCI6MjEwNjQwMjcxM30.pv6L9dMdHQocOnlbjRqXA46DkIssqmHCwxnrdTJTy4I';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Obtener un user_id existente para los reportes
async function obtenerUserId() {
  const { data, error } = await supabase
    .from('incidents')
    .select('user_id')
    .not('user_id', 'is', null)
    .limit(1)
    .single();
  if (data?.user_id) return data.user_id;
  // Fallback: usar un UUID de placeholder
  return '00000000-0000-0000-0000-000000000001';
}

// Imagenes publicas de Unsplash — temáticas de infraestructura urbana
const FOTOS = {
  hueco_via: [
    'https://images.unsplash.com/photo-1464863979621-258859e62245?w=800&q=80',
    'https://images.unsplash.com/photo-1515162305285-0293e4767cc2?w=800&q=80',
    'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=800&q=80',
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=800&q=80',
    'https://images.unsplash.com/photo-1504328345606-18bbc8c9d7d1?w=800&q=80',
    'https://images.unsplash.com/photo-1573164574511-73c773193279?w=800&q=80',
  ],
  servicios_publicos: [
    'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=800&q=80',
    'https://images.unsplash.com/photo-1504916992623-9d10d9a7e2ef?w=800&q=80',
    'https://images.unsplash.com/photo-1517077304055-6e89abbf09b0?w=800&q=80',
    'https://images.unsplash.com/photo-1565793979893-cc2b59d8d4e8?w=800&q=80',
  ],
  aseo_parques: [
    'https://images.unsplash.com/photo-1558618047-f4e70c4b6b48?w=800&q=80',
    'https://images.unsplash.com/photo-1534081333815-ae5019106622?w=800&q=80',
    'https://images.unsplash.com/photo-1569702826695-6f0bdd40dce3?w=800&q=80',
    'https://images.unsplash.com/photo-1504328345606-18bbc8c9d7d1?w=800&q=80',
  ],
  comunitario: [
    'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=800&q=80',
    'https://images.unsplash.com/photo-1491438590914-bc09fcaaf77a?w=800&q=80',
    'https://images.unsplash.com/photo-1516156008625-3a9d6067fab5?w=800&q=80',
  ],
};

function foto(cat, i) {
  const arr = FOTOS[cat] || FOTOS.hueco_via;
  return arr[i % arr.length];
}

// Fechas distribuidas en los últimos 60 días
function fechaAleatoria(diasAtras) {
  const d = new Date();
  d.setDate(d.getDate() - diasAtras);
  d.setHours(Math.floor(Math.random() * 14) + 7); // entre 7am y 9pm
  d.setMinutes(Math.floor(Math.random() * 60));
  return d.toISOString();
}

const REPORTES_BASE = [
  // ── Cuadrante Q-01 — Centro Histórico ──────────────────────────
  {
    category: 'hueco_via',   severity: 'critico',
    title: 'Hueco profundo en Carrera 15 con Calle 5',
    description: 'Hueco de aproximadamente 60cm de diámetro y 20cm de profundidad sobre la Carrera 15, frente a la Alcaldía Municipal. Pone en riesgo a motociclistas y peatones. Se ha formado acumulación de agua lluvia dentro.',
    latitude: 3.9024, longitude: -76.3011,
    address: 'Carrera 15 #5-32, Centro Histórico, Buga',
    quadrant: 'Q-01', status: 'pendiente',
    photoIndex: 0,
    diasAtras: 2,
  },
  {
    category: 'servicios_publicos', severity: 'alta',
    title: 'Luminaria apagada — Parque Cabal sector norte',
    description: 'Tres farolas del alumbrado público llevan más de 10 días apagadas en el sector norte del Parque Cabal. La zona queda completamente oscura desde las 6pm, generando inseguridad.',
    latitude: 3.9005, longitude: -76.3025,
    address: 'Parque Cabal, Carrera 14 #7-00, Centro, Buga',
    quadrant: 'Q-01', status: 'en_proceso',
    photoIndex: 0,
    diasAtras: 10,
  },
  {
    category: 'aseo_parques', severity: 'media',
    title: 'Acumulación de basuras — Calle 7 esquina Carrera 13',
    description: 'Punto de disposición ilegal de residuos sólidos. Se acumulan bolsas de basura, escombros y muebles viejos. El carro recolector no ha pasado en 5 días.',
    latitude: 3.9012, longitude: -76.3019,
    address: 'Calle 7 #13-45, Centro, Buga',
    quadrant: 'Q-01', status: 'resuelto',
    photoIndex: 0,
    diasAtras: 25,
  },

  // ── Cuadrante Q-02 — Basílica / Sector Religioso ───────────────
  {
    category: 'hueco_via',   severity: 'alta',
    title: 'Via deteriorada frente a la Basílica del Señor de los Milagros',
    description: 'Tramo de 15 metros de la vía principal frente a la Basílica presenta hundimiento del pavimento y múltiples baches. Alta afluencia de turistas y peregrinos hace urgente la reparación.',
    latitude: 3.9032, longitude: -76.2998,
    address: 'Carrera 14 #2-96, Barrio Lourdes, Buga',
    quadrant: 'Q-02', status: 'en_proceso',
    photoIndex: 1,
    diasAtras: 7,
  },
  {
    category: 'aseo_parques', severity: 'media',
    title: 'Daño en bancas del parque frente a la Basílica',
    description: 'Cuatro bancas del parque frente a la Basílica presentan deterioro severo: tablas rotas, tornillos expuestos y pintura totalmente desgastada. Riesgo de lesiones para visitantes.',
    latitude: 3.9029, longitude: -76.3002,
    address: 'Parque Inmaculada Concepción, Buga',
    quadrant: 'Q-02', status: 'pendiente',
    photoIndex: 1,
    diasAtras: 4,
  },

  // ── Cuadrante Q-03 — Barrio El Jardín ─────────────────────────
  {
    category: 'servicios_publicos', severity: 'critico',
    title: 'Rotura de tubería de acueducto — Calle 15 El Jardín',
    description: 'Fuga mayor de agua potable en la Calle 15 con Carrera 7, sector El Jardín. El agua lleva 6 horas brotando por el pavimento, inundando andenes y generando un cráter en la vía.',
    latitude: 3.8956, longitude: -76.3089,
    address: 'Calle 15 #7-22, Barrio El Jardín, Buga',
    quadrant: 'Q-03', status: 'en_proceso',
    photoIndex: 1,
    diasAtras: 1,
  },
  {
    category: 'hueco_via',   severity: 'alta',
    title: 'Bache en intersección Calle 14 con Carrera 8 — El Jardín',
    description: 'Bache de gran tamaño en intersección crítica. Ya causó caída de un motociclista la semana pasada. Requiere atención urgente antes de que llueva nuevamente.',
    latitude: 3.8963, longitude: -76.3078,
    address: 'Calle 14 con Carrera 8, Barrio El Jardín, Buga',
    quadrant: 'Q-03', status: 'pendiente',
    photoIndex: 2,
    diasAtras: 8,
  },
  {
    category: 'comunitario', severity: 'baja',
    title: 'Grafitis en muro del colegio El Jardín',
    description: 'El muro perimetral del Colegio El Jardín amaneció con grafitis. Las pintadas cubren aproximadamente 30 metros de muro. Los estudiantes y padres de familia solicitan atención.',
    latitude: 3.8970, longitude: -76.3095,
    address: 'Carrera 7 #14-10, Barrio El Jardín, Buga',
    quadrant: 'Q-03', status: 'resuelto',
    photoIndex: 0,
    diasAtras: 30,
  },

  // ── Cuadrante Q-04 — La Independencia ─────────────────────────
  {
    category: 'aseo_parques', severity: 'alta',
    title: 'Escombros bloqueando vía — Barrio La Independencia',
    description: 'Volumen de escombros de construcción abandenado cubre más del 50% del ancho de la vía en la Carrera 4. Los vehículos no pueden circular con normalidad y los peatones deben caminar por la calzada vehicular.',
    latitude: 3.9067, longitude: -76.2934,
    address: 'Carrera 4 #18-55, Barrio La Independencia, Buga',
    quadrant: 'Q-04', status: 'pendiente',
    photoIndex: 2,
    diasAtras: 3,
  },
  {
    category: 'servicios_publicos', severity: 'media',
    title: 'Semáforo dañado — Carrera 4 con Calle 20',
    description: 'Semáforo peatonal no funciona desde hace 4 días. La intersección es de alta circulación y sin señalización se presentan conflictos viales especialmente en horas pico.',
    latitude: 3.9072, longitude: -76.2945,
    address: 'Carrera 4 con Calle 20, La Independencia, Buga',
    quadrant: 'Q-04', status: 'en_proceso',
    photoIndex: 2,
    diasAtras: 5,
  },

  // ── Cuadrante Q-05 — Santa Rita ───────────────────────────────
  {
    category: 'hueco_via',   severity: 'media',
    title: 'Via en mal estado — Barrio Santa Rita Carrera 2',
    description: 'La Carrera 2 del Barrio Santa Rita tiene múltiples huecos y hundimientos a lo largo de 200 metros. Las lluvias recientes empeoraron el deterioro. Los residentes llevan 3 meses reportando el problema.',
    latitude: 3.8923, longitude: -76.3123,
    address: 'Carrera 2 #12-34, Barrio Santa Rita, Buga',
    quadrant: 'Q-05', status: 'resuelto',
    photoIndex: 3,
    diasAtras: 45,
  },
  {
    category: 'aseo_parques', severity: 'baja',
    title: 'Parque Santa Rita sin mantenimiento',
    description: 'El parque del barrio Santa Rita lleva más de un mes sin poda de cesped, limpieza de senderos o revisión de juegos infantiles. Los columpios están oxidados y el pasto supera el metro de altura.',
    latitude: 3.8930, longitude: -76.3130,
    address: 'Parque Santa Rita, Calle 10 #2-00, Buga',
    quadrant: 'Q-05', status: 'en_proceso',
    photoIndex: 1,
    diasAtras: 32,
  },

  // ── Cuadrante Q-06 — Sector Industrial ───────────────────────
  {
    category: 'servicios_publicos', severity: 'critico',
    title: 'Poste de energía caído — Zona Industrial Buga',
    description: 'Poste de energía eléctrica caído sobre la vía en el sector industrial. Los cables están en la calzada y representan riesgo de electrocución. Área acordonada por residentes. URGENTE.',
    latitude: 3.8867, longitude: -76.2945,
    address: 'Carrera 25 #35-10, Zona Industrial, Buga',
    quadrant: 'Q-06', status: 'resuelto',
    photoIndex: 3,
    diasAtras: 55,
  },
  {
    category: 'hueco_via',   severity: 'alta',
    title: 'Hundimiento de calzada — Acceso vía industrial',
    description: 'La vía de acceso principal a la zona industrial presenta un hundimiento de aproximadamente 40cm de profundidad y 2 metros de largo. Los camiones de carga deben hacer maniobras peligrosas para evitarlo.',
    latitude: 3.8875, longitude: -76.2958,
    address: 'Vía Industrial Buga, Carrera 24 #38-00',
    quadrant: 'Q-06', status: 'en_proceso',
    photoIndex: 4,
    diasAtras: 12,
  },

  // ── Cuadrante Q-07 — Av. Circunvalar ─────────────────────────
  {
    category: 'hueco_via',   severity: 'critico',
    title: 'Bache enorme en Av. Circunvalar frente a Clínica',
    description: 'Bache de 1 metro de diámetro y 30cm de profundidad en la Av. Circunvalar frente a la clínica. Las ambulancias deben esquivarlo constantemente, afectando los tiempos de respuesta en emergencias médicas.',
    latitude: 3.9089, longitude: -76.3089,
    address: 'Av. Circunvalar #24-55, frente a Clínica, Buga',
    quadrant: 'Q-07', status: 'pendiente',
    photoIndex: 5,
    diasAtras: 2,
  },
  {
    category: 'servicios_publicos', severity: 'media',
    title: 'Alcantarilla colapsada — Circunvalar con Carrera 2',
    description: 'La tapa de la alcantarilla en la intersección de la Av. Circunvalar con la Carrera 2 está rota y hundida. Durante las lluvias el agua no drena y se forman charcos que ocupan toda la vía.',
    latitude: 3.9095, longitude: -76.3078,
    address: 'Av. Circunvalar con Carrera 2, Buga',
    quadrant: 'Q-07', status: 'en_proceso',
    photoIndex: 3,
    diasAtras: 15,
  },

  // ── Cuadrante Q-08 — Villa del Sol ───────────────────────────
  {
    category: 'comunitario', severity: 'media',
    title: 'Daño en muro de contención — Villa del Sol',
    description: 'El muro de contención de la quebrada que pasa por el Barrio Villa del Sol presenta grietas verticales y secciones desplomadas. Con el invierno aproximándose, existe riesgo de desbordamiento.',
    latitude: 3.9134, longitude: -76.3012,
    address: 'Quebrada La Paila, Barrio Villa del Sol, Buga',
    quadrant: 'Q-08', status: 'pendiente',
    photoIndex: 1,
    diasAtras: 6,
  },
  {
    category: 'aseo_parques', severity: 'alta',
    title: 'Vertimiento ilegal de aguas residuales — Villa del Sol',
    description: 'Se detectó vertimiento de aguas residuales industriales directamente a la quebrada del barrio. Se percibe fuerte olor y cambio de coloración del agua. Vecinos reportan casos de dermatitis.',
    latitude: 3.9140, longitude: -76.3005,
    address: 'Quebrada La Paila sector 2, Villa del Sol, Buga',
    quadrant: 'Q-08', status: 'en_proceso',
    photoIndex: 2,
    diasAtras: 9,
  },

  // ── Cuadrante Q-09 — Sector Universidades ────────────────────
  {
    category: 'hueco_via', severity: 'media',
    title: 'Pavimento deteriorado — Via a Univalle Buga',
    description: 'La vía de acceso a Univalle Pacífico presenta deterioro generalizado del pavimento. Estudiantes que usan bicicleta han reportado caídas. Se requiere bacheo urgente de al menos 500 metros.',
    latitude: 3.9050, longitude: -76.2912,
    address: 'Carretera Buga-Tuluá Km 3, sector universidades',
    quadrant: 'Q-09', status: 'pendiente',
    photoIndex: 0,
    diasAtras: 18,
  },
  {
    category: 'servicios_publicos', severity: 'baja',
    title: 'Daño en red de gas — Calle 23 sector universidades',
    description: 'Olor a gas en la Calle 23 del sector universitario. Los vecinos perciben el olor desde la tarde. Se presume daño en la red de distribución de gas natural. Área evacuada parcialmente.',
    latitude: 3.9044, longitude: -76.2925,
    address: 'Calle 23 #9-15, Sector Universidades, Buga',
    quadrant: 'Q-09', status: 'resuelto',
    photoIndex: 0,
    diasAtras: 20,
  },

  // ── Cuadrante Q-10 — San Marcos ──────────────────────────────
  {
    category: 'aseo_parques', severity: 'media',
    title: 'Árboles caídos obstruyendo vía — San Marcos',
    description: 'Dos árboles de gran tamaño cayeron sobre la Carrera 11 del Barrio San Marcos tras el temporal de anoche. Uno de ellos afectó el cableado eléctrico. La vía está totalmente bloqueada.',
    latitude: 3.8978, longitude: -76.3045,
    address: 'Carrera 11 #20-33, Barrio San Marcos, Buga',
    quadrant: 'Q-10', status: 'resuelto',
    photoIndex: 3,
    diasAtras: 40,
  },
  {
    category: 'comunitario', severity: 'alta',
    title: 'Edificio abandonado con riesgo estructural — San Marcos',
    description: 'Edificio de 2 pisos en la Calle 22 del barrio San Marcos se encuentra en estado ruinoso. Las paredes presentan inclinación visible y ya han caído cascotes sobre el andén donde transitan peatones.',
    latitude: 3.8984, longitude: -76.3038,
    address: 'Calle 22 #11-45, Barrio San Marcos, Buga',
    quadrant: 'Q-10', status: 'en_proceso',
    photoIndex: 2,
    diasAtras: 14,
  },

  // ── Cuadrante Q-11 — El Prado ────────────────────────────────
  {
    category: 'hueco_via', severity: 'baja',
    title: 'Señalización vial borrada — Sector El Prado',
    description: 'Las líneas de demarcación vial (cebras peatonales y líneas de carril) están completamente borradas en la Calle 30 del sector El Prado. Los conductores no respetan los pasos peatonales.',
    latitude: 3.9115, longitude: -76.2978,
    address: 'Calle 30 #5-80, Barrio El Prado, Buga',
    quadrant: 'Q-11', status: 'pendiente',
    photoIndex: 1,
    diasAtras: 22,
  },
  {
    category: 'servicios_publicos', severity: 'alta',
    title: 'Medidor de agua dañado y fuga constante — El Prado',
    description: 'El medidor de agua del bloque 5 del conjunto residencial El Prado está roto y genera una fuga continua. Lleva 72 horas corriendo agua permanentemente. El consumo se disparará en la factura del conjunto.',
    latitude: 3.9120, longitude: -76.2985,
    address: 'Conjunto El Prado, Bloque 5, Calle 30 #4-20, Buga',
    quadrant: 'Q-11', status: 'en_proceso',
    photoIndex: 1,
    diasAtras: 3,
  },

  // ── Cuadrante Q-12 — La Sultana ──────────────────────────────
  {
    category: 'comunitario', severity: 'media',
    title: 'Juegos infantiles rotos — Parque La Sultana',
    description: 'El tobogán y dos columpios del parque infantil de La Sultana están completamente rotos. Los padres de familia temen que sus hijos sufran lesiones. Se solicita reparación urgente o retiro temporal.',
    latitude: 3.8845, longitude: -76.3067,
    address: 'Parque La Sultana, Calle 5 Sur #15-00, Buga',
    quadrant: 'Q-12', status: 'resuelto',
    photoIndex: 0,
    diasAtras: 60,
  },
  {
    category: 'aseo_parques', severity: 'baja',
    title: 'Contenedores de basura desbordados — La Sultana',
    description: 'Los contenedores del parque La Sultana llevan 4 días sin ser recogidos. Los desechos se derraman sobre el andén y atraen roedores y perros callejeros. Los vecinos no pueden usar las zonas verdes.',
    latitude: 3.8850, longitude: -76.3072,
    address: 'Carrera 15 Sur #5-30, Barrio La Sultana, Buga',
    quadrant: 'Q-12', status: 'pendiente',
    photoIndex: 2,
    diasAtras: 4,
  },
];

async function main() {
  console.log('Conectando a Supabase...');
  
  // Obtener un user_id válido existente
  const userId = await obtenerUserId();
  console.log('User ID para seeding:', userId);

  const ahora = new Date();
  const inserts = REPORTES_BASE.map((r, idx) => {
    const createdAt = fechaAleatoria(r.diasAtras);
    const updatedAt = r.status !== 'pendiente'
      ? new Date(new Date(createdAt).getTime() + (Math.random() * 48 + 2) * 3600000).toISOString()
      : createdAt;

    return {
      user_id:     userId,
      category:    r.category,
      severity:    r.severity,
      title:       r.title,
      description: r.description,
      latitude:    r.latitude  + (Math.random() - 0.5) * 0.001, // variacion minima para realismo
      longitude:   r.longitude + (Math.random() - 0.5) * 0.001,
      photo_url:   foto(r.category, r.photoIndex + idx),
      status:      r.status,
      quadrant:    r.quadrant,
      address:     r.address,
      created_at:  createdAt,
      updated_at:  updatedAt,
      admin_notes: r.status === 'resuelto' ? 'Caso atendido y cerrado satisfactoriamente.' : null,
    };
  });

  console.log(`Insertando ${inserts.length} reportes...`);

  const { data, error } = await supabase
    .from('incidents')
    .insert(inserts)
    .select('id, title, status, quadrant');

  if (error) {
    console.error('Error al insertar:', error.message);
    console.error('Detalle:', error);
    process.exit(1);
  }

  console.log('\n--- Reportes insertados exitosamente ---');
  data.forEach((r, i) => {
    console.log(`  [${i+1}] ${r.quadrant} | ${r.status.padEnd(10)} | ${r.title.substring(0, 55)}`);
  });
  console.log(`\nTotal: ${data.length} reportes creados en Supabase.`);
  console.log('Recarga el panel admin para verlos.');
}

main();
