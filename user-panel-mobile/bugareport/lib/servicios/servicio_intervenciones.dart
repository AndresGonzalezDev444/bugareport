import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:bugareport/modelos/contenido_ciudadano.dart';
import 'package:bugareport/servicios/servicio_logger.dart';
import 'package:bugareport/servicios/servicio_notificaciones.dart';
import 'package:bugareport/servicios/utilidades_servicio.dart';

/// Intervenciones urbanas vigentes (HU9) y avisos locales de nuevas.
class ServicioIntervenciones {
  ServicioIntervenciones._();
  static final ServicioIntervenciones instancia = ServicioIntervenciones._();

  static const _claveVistas = 'intervenciones_vistas';
  static const _maxAvisos = 3;
  bool _revisando = false;

  /// Intervenciones publicadas y que aún no terminan.
  Future<List<Intervencion>> obtenerVigentes() async {
    try {
      final ahora = DateTime.now().toUtc().toIso8601String();
      final filas = await Supabase.instance.client
          .from('interventions')
          .select()
          .eq('published', true)
          .gte('ends_at', ahora)
          .order('starts_at', ascending: true);
      return (filas as List)
          .map((f) => Intervencion.desdeJson(f as Map<String, dynamic>))
          .toList();
    } catch (e) {
      throw UtilidadesServicio.traducir(e, accion: 'cargar las intervenciones');
    }
  }

  /// Notifica intervenciones nunca vistas. Prioriza las que coinciden con el
  /// sector/cuadrante de algún reporte del ciudadano. Nunca lanza.
  Future<void> revisarNuevas({List<Intervencion>? vigentesPrecargadas}) async {
    if (_revisando) return;
    _revisando = true;
    try {
      final vigentes = vigentesPrecargadas ?? await obtenerVigentes();
      if (vigentes.isEmpty) return;

      final prefs = await SharedPreferences.getInstance();
      final vistas = (prefs.getStringList(_claveVistas) ?? []).toSet();
      final nuevas = vigentes.where((i) => !vistas.contains(i.id)).toList();
      if (nuevas.isEmpty) return;

      final sectores = await _sectoresDelCiudadano();
      bool coincide(Intervencion i) {
        final sec = i.sector.trim().toLowerCase();
        if (sec.isEmpty || sectores.isEmpty) return false;
        return sectores.any((s) => sec == s || sec.contains(s) || s.contains(sec));
      }

      nuevas.sort((a, b) {
        final pa = coincide(a) ? 0 : 1;
        final pb = coincide(b) ? 0 : 1;
        return pa.compareTo(pb);
      });

      for (final i in nuevas.take(_maxAvisos)) {
        await ServicioNotificaciones.instancia.notificarIntervencion(
          id: i.id,
          titulo: i.titulo,
          sector: i.sector,
          prioritaria: coincide(i),
        );
      }
      // Se marcan todas como vistas para no repetir avisos.
      vistas.addAll(nuevas.map((i) => i.id));
      await prefs.setStringList(_claveVistas, vistas.toList());
    } catch (e, t) {
      ServicioLogger.advertencia(
        'No se pudo revisar intervenciones: ${e.runtimeType}',
        componente: 'Intervenciones',
      );
      assert(() {
        // ignore: avoid_print
        print(t);
        return true;
      }());
    } finally {
      _revisando = false;
    }
  }

  Future<Set<String>> _sectoresDelCiudadano() async {
    final uid = UtilidadesServicio.idUsuario;
    if (uid == null) return {};
    try {
      final filas = await Supabase.instance.client
          .from('incidents')
          .select('quadrant')
          .eq('user_id', uid);
      return (filas as List)
          .map((f) => ((f as Map)['quadrant'] as String?)?.trim().toLowerCase())
          .whereType<String>()
          .where((s) => s.isNotEmpty)
          .toSet();
    } catch (_) {
      return {};
    }
  }
}
