import 'dart:io';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:bugareport/modelos/contenido_ciudadano.dart';
import 'package:bugareport/servicios/servicio_almacenamiento.dart';
import 'package:bugareport/servicios/utilidades_servicio.dart';

/// Calificación de atención (HU7) y solicitudes de reapertura (HU8)
/// sobre incidentes resueltos.
class ServicioPostResolucion {
  ServicioPostResolucion._();
  static final ServicioPostResolucion instancia = ServicioPostResolucion._();

  SupabaseClient get _c => Supabase.instance.client;

  // ── HU7: calificaciones ──

  /// Devuelve la calificación del usuario para el incidente, o null.
  /// Si la tabla no existe devuelve null (se mostrará el botón).
  Future<CalificacionIncidente?> obtenerCalificacion(String idIncidente) async {
    final uid = UtilidadesServicio.idUsuario;
    if (uid == null) return null;
    try {
      final fila = await _c
          .from('incident_ratings')
          .select()
          .eq('incident_id', idIncidente)
          .eq('user_id', uid)
          .maybeSingle();
      return fila == null ? null : CalificacionIncidente.desdeJson(fila);
    } catch (_) {
      return null;
    }
  }

  /// Carga en lote las calificaciones del usuario para varios incidentes.
  /// Devuelve mapa vacío con gracia si la tabla aún no existe o hay error.
  Future<Map<String, CalificacionIncidente>> obtenerCalificacionesPorIncidentes(
    List<String> idsIncidentes,
  ) async {
    final uid = UtilidadesServicio.idUsuario;
    if (uid == null || idsIncidentes.isEmpty) return {};
    try {
      final filas = await _c
          .from('incident_ratings')
          .select()
          .eq('user_id', uid)
          .inFilter('incident_id', idsIncidentes);
      final mapa = <String, CalificacionIncidente>{};
      for (final f in (filas as List).cast<Map<String, dynamic>>()) {
        final id = f['incident_id'] as String?;
        if (id != null) mapa[id] = CalificacionIncidente.desdeJson(f);
      }
      return mapa;
    } catch (_) {
      return {};
    }
  }

  Future<CalificacionIncidente> calificar({
    required String idIncidente,
    required int estrellas,
    String? comentario,
  }) async {
    final uid = UtilidadesServicio.idUsuario;
    if (uid == null) throw const ExcepcionServicio('Inicia sesión para calificar.');
    final texto = comentario?.trim();
    try {
      await _c.from('incident_ratings').insert({
        'incident_id': idIncidente,
        'user_id': uid,
        'rating': estrellas,
        'comment': (texto == null || texto.isEmpty) ? null : texto,
      });
      return CalificacionIncidente(estrellas: estrellas, comentario: texto);
    } catch (e) {
      final ex = UtilidadesServicio.traducir(e, accion: 'enviar tu calificación');
      if (ex.duplicado) {
        throw const ExcepcionServicio(
          'Ya calificaste la atención de este reporte.',
          duplicado: true,
        );
      }
      throw ex;
    }
  }

  // ── HU8: reaperturas ──

  /// Última solicitud de reapertura del usuario para el incidente, o null.
  Future<SolicitudReapertura?> obtenerUltimaReapertura(String idIncidente) async {
    final uid = UtilidadesServicio.idUsuario;
    if (uid == null) return null;
    try {
      final filas = await _c
          .from('reopen_requests')
          .select()
          .eq('incident_id', idIncidente)
          .eq('user_id', uid)
          .order('created_at', ascending: false)
          .limit(1);
      if ((filas as List).isEmpty) return null;
      return SolicitudReapertura.desdeJson(filas.first);
    } catch (_) {
      return null;
    }
  }

  /// Carga en lote la última solicitud de reapertura por cada incidente.
  /// Devuelve mapa vacío con gracia si la tabla aún no existe o hay error.
  Future<Map<String, SolicitudReapertura>> obtenerReaperturasPorIncidentes(
    List<String> idsIncidentes,
  ) async {
    final uid = UtilidadesServicio.idUsuario;
    if (uid == null || idsIncidentes.isEmpty) return {};
    try {
      final filas = await _c
          .from('reopen_requests')
          .select()
          .eq('user_id', uid)
          .inFilter('incident_id', idsIncidentes)
          .order('created_at', ascending: false);
      final mapa = <String, SolicitudReapertura>{};
      for (final f in (filas as List).cast<Map<String, dynamic>>()) {
        final id = f['incident_id'] as String?;
        if (id != null && !mapa.containsKey(id)) {
          mapa[id] = SolicitudReapertura.desdeJson(f);
        }
      }
      return mapa;
    } catch (_) {
      return {};
    }
  }

  Future<SolicitudReapertura> solicitarReapertura({
    required String idIncidente,
    required String justificacion,
    List<File> fotos = const [],
  }) async {
    final uid = UtilidadesServicio.idUsuario;
    if (uid == null) throw const ExcepcionServicio('Inicia sesión para continuar.');
    try {
      // Evitar un segundo pendiente (el índice único también lo impide).
      final pendientes = await _c
          .from('reopen_requests')
          .select('id')
          .eq('incident_id', idIncidente)
          .eq('status', 'pendiente')
          .limit(1);
      if ((pendientes as List).isNotEmpty) {
        throw const ExcepcionServicio(
          'Ya existe una solicitud de reapertura pendiente para este reporte.',
          duplicado: true,
        );
      }

      final urls = <String>[];
      for (final f in fotos) {
        urls.add(await ServicioAlmacenamiento.instancia.subirFoto(f, uid));
      }

      final fila = await _c
          .from('reopen_requests')
          .insert({
            'incident_id': idIncidente,
            'user_id': uid,
            'justification': justificacion.trim(),
            'evidence_urls': urls,
            'status': 'pendiente',
          })
          .select()
          .single();
      return SolicitudReapertura.desdeJson(fila);
    } on ExcepcionAlmacenamiento catch (e) {
      throw ExcepcionServicio(e.mensaje);
    } catch (e) {
      final ex = UtilidadesServicio.traducir(e, accion: 'enviar la solicitud');
      if (ex.duplicado) {
        throw const ExcepcionServicio(
          'Ya existe una solicitud de reapertura pendiente para este reporte.',
          duplicado: true,
        );
      }
      throw ex;
    }
  }
}
