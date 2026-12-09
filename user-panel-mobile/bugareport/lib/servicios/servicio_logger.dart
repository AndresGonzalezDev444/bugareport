import 'package:supabase_flutter/supabase_flutter.dart';

/// Logger interno de BugaReport.
///
/// Escribe mensajes de depuración y errores en la consola con formato
/// consistente: timestamp + nivel + componente + mensaje.
///
/// [error] además registra el evento, de forma best-effort (fire-and-forget,
/// nunca lanza), en la tabla `system_logs` con datos SANITIZADOS (sin
/// contraseñas, tokens, correos, teléfonos ni nombres).
class ServicioLogger {
  ServicioLogger._();

  static bool _habilitado = true;

  /// Evita reentradas: si el insert remoto falla no se reintenta ni se loguea.
  static final Map<String, DateTime> _ultimoEnvio = {};
  static const _ventanaAntiRuido = Duration(seconds: 60);

  /// Habilita o deshabilita el logger (para tests).
  static void configurar({bool habilitado = true}) {
    _habilitado = habilitado;
  }

  /// Mensaje informativo — flujo normal de la app.
  static void info(
    String mensaje, {
    String? componente,
  }) {
    if (!_habilitado) return;
    // ignore: avoid_print
    print('[INFO][${_ahora()}]${_comp(componente)} $mensaje');
  }

  /// Advertencia — algo no ideal pero la app puede continuar.
  static void advertencia(
    String mensaje, {
    String? componente,
  }) {
    if (!_habilitado) return;
    // ignore: avoid_print
    print('[WARN][${_ahora()}]${_comp(componente)} $mensaje');
  }

  /// Error técnico — se registra con traza completa para el desarrollador.
  /// Al ciudadano NUNCA se le muestra este mensaje.
  ///
  /// [operacion] (opcional): sync | auth | realtime | upload ... Si se indica,
  /// se envía también a `system_logs`.
  static void error(
    String mensaje, {
    Object? excepcion,
    StackTrace? traza,
    String? componente,
    String? operacion,
  }) {
    if (!_habilitado) return;
    final buffer = StringBuffer()
      ..write('[ERROR][${_ahora()}]${_comp(componente)} $mensaje');

    if (excepcion != null) {
      buffer.write('\n  → Excepción: $excepcion');
    }
    if (traza != null) {
      // Solo las primeras 5 líneas de la traza para no saturar los logs
      final lineas = traza.toString().split('\n').take(5).join('\n  ');
      buffer.write('\n  → Traza:\n  $lineas');
    }
    // ignore: avoid_print
    print(buffer.toString());

    _registrarRemoto(
      mensaje: mensaje,
      componente: componente,
      operacion: operacion ?? 'general',
      excepcion: excepcion,
    );
  }

  // ── Registro remoto (system_logs) ──

  static void _registrarRemoto({
    required String mensaje,
    required String? componente,
    required String operacion,
    required Object? excepcion,
  }) {
    try {
      // No aplicar ventana anti-ruido de 60s en intentos de auth para que
      // la detección de anomalías (HU11) pueda contar fallos repetidos.
      if (operacion != 'auth') {
        final clave = '$componente|$operacion|$mensaje';
        final ahora = DateTime.now();
        final previo = _ultimoEnvio[clave];
        if (previo != null && ahora.difference(previo) < _ventanaAntiRuido) {
          return;
        }
        _ultimoEnvio[clave] = ahora;
      }

      final fila = {
        'source': 'mobile',
        'component': componente == null ? null : sanitizar(componente, max: 60),
        'operation': sanitizar(operacion, max: 40),
        'level': 'error',
        'message': sanitizar(mensaje),
        'meta': {
          if (excepcion != null)
            'exception_type': sanitizar(excepcion.runtimeType.toString(), max: 80),
        },
      };

      Supabase.instance.client.from('system_logs').insert(fila).then((_) {}).catchError((_) {
        // Sin reintento ni log: evita bucles.
      });
    } catch (_) {
      // Nunca lanza.
    }
  }

  static final List<(RegExp, String)> _patrones = [
    // JWTs
    (RegExp(r'eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]*'), '[token]'),
    // Headers Bearer / Authorization
    (RegExp(r'bearer\s+[A-Za-z0-9._\-]+', caseSensitive: false), 'Bearer [token]'),
    // Pares clave-valor con comillas (JSON o mapas) para credenciales y PII (incluidos nombres)
    (
      RegExp(
        r'''["']?(password|contrasena|contraseña|pass|pwd|token|apikey|api_key|secret|access_token|refresh_token|authorization|email|correo|phone|telefono|teléfono|celular|movil|móvil|name|nombre|nombre_completo|full_name|fullname|apellido|apellidos|username|user_name|documento|numero_documento|cedula|cédula)["']?\s*[:=]\s*["'][^"']*["']''',
        caseSensitive: false,
      ),
      r'$1=[oculto]'
    ),
    // Pares clave-valor sin comillas para credenciales y PII (incluidos nombres)
    (
      RegExp(
        r'(password|contrasena|contraseña|pass|pwd|token|apikey|api_key|secret|access_token|refresh_token|authorization|email|correo|phone|telefono|teléfono|celular|movil|móvil|name|nombre|nombre_completo|full_name|fullname|apellido|apellidos|username|user_name|documento|numero_documento|cedula|cédula)\s*[:=]\s*[^\s,;}\]]+',
        caseSensitive: false,
      ),
      r'$1=[oculto]'
    ),
    // Correos electrónicos sueltos
    (RegExp(r'[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}'), '[correo]'),
    // Teléfonos o números de documento largos
    (RegExp(r'\+?\d[\d\s\-().]{6,}\d'), '[numero]'),
    // Cadenas opacas largas (posibles claves/tokens)
    (RegExp(r'\b[A-Za-z0-9_\-]{32,}\b'), '[oculto]'),
  ];

  /// Enmascara datos sensibles (tokens, contraseñas, correos, teléfonos, nombres).
  static String sanitizar(String texto, {int max = 300}) {
    var s = texto;
    for (final (re, reemplazo) in _patrones) {
      s = s.replaceAllMapped(re, (m) {
        if (reemplazo.contains(r'$1')) {
          return '${m.group(1)}=[oculto]';
        }
        return reemplazo;
      });
    }
    return s.length > max ? s.substring(0, max) : s;
  }

  // ── Helpers privados ──

  static String _ahora() {
    final now = DateTime.now();
    return '${now.hour.toString().padLeft(2, '0')}:'
        '${now.minute.toString().padLeft(2, '0')}:'
        '${now.second.toString().padLeft(2, '0')}';
  }

  static String _comp(String? componente) {
    return componente != null ? '[$componente]' : '';
  }
}
