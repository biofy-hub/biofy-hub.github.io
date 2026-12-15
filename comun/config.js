/* Biofy Hub · configuración.
   Es el ÚNICO sitio que cambia al mudar la web a nuestro hosting (ver README, «Migración»).
   Aquí no va nunca una contraseña ni una clave. */
window.HUB_CONFIG = {
  nombre: 'Biofy Hub',
  // Dónde se guardan los datos. Hoy: «github» (repositorios privados). Mañana: «servidor».
  datos: { tipo: 'github' },
  // Cómo se entra. Hoy: «cifrado» (llavero por persona en comun/llaveros.js). Mañana: «servidor».
  acceso: { tipo: 'cifrado', recordarDias: 14, recordarDispositivoDias: 90,   // la TV y otros dispositivos: 90 días (Juan, 20/11)
    // Dónde publica el panel de Accesos los llaveros nuevos (la propia web en GitHub Pages).
    publicar: { owner: 'biofy-hub', repo: 'biofy-hub.github.io', rama: 'gh-pages', ruta: 'comun/llaveros.json' } },
  // Prefijo de lo que se guarda en el navegador (tema, sesión).
  almacen: 'hub_'
};

/* Módulos del Hub.
   permiso: la clave del permiso de cada persona (archivo de accesos).
   ruta:    carpeta del módulo dentro del Hub (siempre relativa).
   fuera:   SOLO mientras se mete en el Hub: abre la web de siempre.
   estado:  «uso» (funciona) u «obra» (en construcción). etapa: la del cerebro. */
window.HUB_MODULOS = [
  { id:'comunidad',   permiso:'comunidad',   ruta:'comunidad/', nombre:'Comunidad', etiqueta:'Comunidad', icono:'comunidad', grupo:'personal', estado:'uso', etapa:'beta', desc:'Novedades para el personal.' },   // el texto de la tarjeta lo cambia quien edita Comunidad (sale de sus datos),
  { id:'novedades',   permiso:'novedades',   ruta:'novedades/', nombre:'Novedades', etiqueta:'Novedades', icono:'megafono', grupo:'personal', estado:'uso', etapa:'alfa', desc:'Ofertas, avisos y novedades del trabajo, para cada equipo.' },
  { id:'pizarra',     permiso:'pizarra',     ruta:'pizarra/', nombre:'Pizarra', etiqueta:'Pizarra', icono:'trofeo', grupo:'ventas', estado:'uso', etapa:'estable', desc:'Las ventas del día en la TV de la reunión matinal.' },
  { id:'dashboard',   permiso:'dashboard',   ruta:'dashboard/', nombre:'Dashboard', etiqueta:'Dashboard', icono:'barras', grupo:'ventas', estado:'uso', etapa:'beta', desc:'Métricas de la red comercial y el Informe Comercial.' },
  { id:'quinielas',   permiso:'quinielas',   ruta:'quinielas/', nombre:'Quinielas', etiqueta:'Quinielas', icono:'quiniela', grupo:'ventas', estado:'uso', etapa:'beta', desc:'La quiniela diaria, firmada con el dedo, y la hoja de producción que sale sola.' },
  { id:'teleoperadoras', permiso:'teleoperadoras', ruta:'teleoperadoras/', nombre:'Teleoperadoras', etiqueta:'Teleoperadoras', icono:'telefono', grupo:'ventas', estado:'uso', etapa:'beta', desc:'Las fichas de registros: repartir, llamar y dar el OK del día.' },
  { id:'mantenimientos', permiso:'mantenimientos', ruta:'mantenimientos/', nombre:'Ventas de mantenimiento', etiqueta:'Mantenimientos', icono:'herramienta', grupo:'ventas', estado:'uso', etapa:'alfa', desc:'Las ventas de mantenimiento de los instaladores y su estado.' },
  { id:'comisiones',  permiso:'comisiones',  nombre:'Comisiones', etiqueta:'Comisiones', icono:'euro', grupo:'ventas', estado:'obra', etapa:'concepto', desc:'Cálculo de las comisiones de la red comercial.' },
  { id:'academia',    permiso:'curso',       ruta:'academia/', nombre:'Academia', etiqueta:'Academia', icono:'birrete', grupo:'formacion', estado:'obra', etapa:'alfa', desc:'El curso e-learning para comerciales, con el método de Cepas.' },
  { id:'fichas',      permiso:'fichas',      ruta:'productos/', nombre:'Fichas de producto', etiqueta:'Productos', icono:'ficha', grupo:'formacion', estado:'uso', etapa:'estable', desc:'Todas nuestras máquinas con su foto, sus datos y su ficha.' },
  { id:'formularios', permiso:'formularios', ruta:'formularios/', nombre:'Formularios', etiqueta:'Formularios', icono:'portapapeles', grupo:'herramientas', estado:'uso', etapa:'beta', desc:'Cuestionarios del equipo y sus respuestas.' },
  { id:'bot',         permiso:'bot',         nombre:'Bot de WhatsApp', etiqueta:'Bot', icono:'chat', grupo:'herramientas', estado:'obra', etapa:'concepto', desc:'Atención automática para las campañas.' },
  { id:'estadistica', permiso:'estadistica', ruta:'estadistica/', nombre:'Estadística', etiqueta:'Estadística', icono:'barras', grupo:'admin', estado:'obra', etapa:'alfa', desc:'Las ventas y el progreso comercial de toda la empresa. Primera versión, con datos inventados.' },   // Hub 8.0 (Juan, 15/12): solo administradores (no tiene perfiles en ACCESOS)
  { id:'accesos',     permiso:'hub',         ruta:'accesos/', nombre:'Accesos', etiqueta:'Accesos', icono:'llave', grupo:'admin', estado:'uso', etapa:'beta', desc:'Altas, bajas y qué módulos ve cada persona.' }
];

window.HUB_GRUPOS = [
  { id:'ventas',       nombre:'Ventas y equipo' },
  { id:'formacion',    nombre:'Formación y producto' },
  { id:'personal',     nombre:'Vida de empresa' },   // Comunidad (Juan, 26/11: debajo de Formación y con otro nombre)
  { id:'herramientas', nombre:'Herramientas' },
  { id:'admin',        nombre:'Administración' }
];

window.HUB_ETAPAS = ['concepto','alfa','beta','estable','definitivo'];
