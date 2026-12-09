// Modelos de contenido para el ciudadano (Sprint 3): intervenciones,
// comunicados, solicitudes, calificaciones y reaperturas.

DateTime _fecha(dynamic v) => DateTime.parse(v as String);

class Intervencion {
  final String id;
  final String titulo;
  final String? descripcion;
  final String tipo;
  final String sector;
  final DateTime inicio;
  final DateTime fin;

  const Intervencion({
    required this.id,
    required this.titulo,
    this.descripcion,
    required this.tipo,
    required this.sector,
    required this.inicio,
    required this.fin,
  });

  factory Intervencion.desdeJson(Map<String, dynamic> j) => Intervencion(
        id: j['id'] as String,
        titulo: j['title'] as String? ?? 'Intervención',
        descripcion: j['description'] as String?,
        tipo: j['kind'] as String? ?? 'otro',
        sector: j['sector'] as String? ?? '',
        inicio: _fecha(j['starts_at']),
        fin: _fecha(j['ends_at']),
      );

  bool get enCurso => !inicio.isAfter(DateTime.now());

  String get etiquetaTipo {
    switch (tipo) {
      case 'mantenimiento':
        return 'Mantenimiento';
      case 'cierre_vial':
        return 'Cierre vial';
      case 'obra':
        return 'Obra';
      default:
        return 'Otro';
    }
  }
}

class Comunicado {
  final String id;
  final String titulo;
  final String cuerpo;
  final bool destacado;
  final DateTime publicadoEn;

  const Comunicado({
    required this.id,
    required this.titulo,
    required this.cuerpo,
    required this.destacado,
    required this.publicadoEn,
  });

  factory Comunicado.desdeJson(Map<String, dynamic> j) => Comunicado(
        id: j['id'] as String,
        titulo: j['title'] as String? ?? '',
        cuerpo: j['body'] as String? ?? '',
        destacado: j['featured'] as bool? ?? false,
        publicadoEn: _fecha(j['publish_at']),
      );
}

class RespuestaSolicitud {
  final String nota;
  final String? autor;
  final DateTime creadoEn;

  const RespuestaSolicitud({required this.nota, this.autor, required this.creadoEn});

  factory RespuestaSolicitud.desdeJson(Map<String, dynamic> j) => RespuestaSolicitud(
        nota: j['note'] as String? ?? '',
        autor: j['author'] as String?,
        creadoEn: _fecha(j['created_at']),
      );
}

class Solicitud {
  final String id;
  final String tipo;
  final String asunto;
  final String descripcion;
  final String estado;
  final DateTime creadoEn;
  final List<RespuestaSolicitud> respuestas;

  const Solicitud({
    required this.id,
    required this.tipo,
    required this.asunto,
    required this.descripcion,
    required this.estado,
    required this.creadoEn,
    this.respuestas = const [],
  });

  factory Solicitud.desdeJson(Map<String, dynamic> j, List<RespuestaSolicitud> respuestas) =>
      Solicitud(
        id: j['id'] as String,
        tipo: j['kind'] as String? ?? 'peticion',
        asunto: j['subject'] as String? ?? '',
        descripcion: j['body'] as String? ?? '',
        estado: j['status'] as String? ?? 'recibida',
        creadoEn: _fecha(j['created_at']),
        respuestas: respuestas,
      );

  static String etiquetaTipo(String t) {
    switch (t) {
      case 'queja':
        return 'Queja';
      case 'reclamo':
        return 'Reclamo';
      case 'sugerencia':
        return 'Sugerencia';
      default:
        return 'Petición';
    }
  }

  String get etiquetaEstado {
    switch (estado) {
      case 'en_revision':
        return 'En revisión';
      case 'respondida':
        return 'Respondida';
      case 'cerrada':
        return 'Cerrada';
      default:
        return 'Recibida';
    }
  }
}

class CalificacionIncidente {
  final int estrellas;
  final String? comentario;

  const CalificacionIncidente({required this.estrellas, this.comentario});

  factory CalificacionIncidente.desdeJson(Map<String, dynamic> j) => CalificacionIncidente(
        estrellas: (j['rating'] as num).toInt(),
        comentario: j['comment'] as String?,
      );
}

class SolicitudReapertura {
  final String id;
  final String estado; // pendiente | aprobada | rechazada
  final String? notaAdmin;

  const SolicitudReapertura({required this.id, required this.estado, this.notaAdmin});

  factory SolicitudReapertura.desdeJson(Map<String, dynamic> j) => SolicitudReapertura(
        id: j['id'] as String,
        estado: j['status'] as String? ?? 'pendiente',
        notaAdmin: j['admin_note'] as String?,
      );
}
