import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:bugareport/modelos/contenido_ciudadano.dart';
import 'package:bugareport/servicios/utilidades_servicio.dart';

/// Comunicados oficiales (HU10).
class ServicioComunicados {
  ServicioComunicados._();
  static final ServicioComunicados instancia = ServicioComunicados._();

  PostgrestFilterBuilder<PostgrestList> _vigentes() {
    final ahora = DateTime.now().toUtc().toIso8601String();
    return Supabase.instance.client
        .from('announcements')
        .select()
        .lte('publish_at', ahora)
        .or('expires_at.is.null,expires_at.gt.$ahora');
  }

  /// Publicados y no vencidos; destacados primero, luego más recientes.
  Future<List<Comunicado>> obtenerVigentes() async {
    try {
      final filas = await _vigentes()
          .order('featured', ascending: false)
          .order('publish_at', ascending: false);
      return (filas as List)
          .map((f) => Comunicado.desdeJson(f as Map<String, dynamic>))
          .toList();
    } catch (e) {
      throw UtilidadesServicio.traducir(e, accion: 'cargar los comunicados');
    }
  }

  /// Destacado más reciente, o null (también si hay cualquier error).
  Future<Comunicado?> obtenerDestacado() async {
    try {
      final filas = await _vigentes()
          .eq('featured', true)
          .order('publish_at', ascending: false)
          .limit(1);
      if ((filas as List).isEmpty) return null;
      return Comunicado.desdeJson(filas.first);
    } catch (_) {
      return null;
    }
  }
}
