import 'package:supabase_flutter/supabase_flutter.dart';

/// Excepción con mensaje apto para mostrar al ciudadano.
class ExcepcionServicio implements Exception {
  final String mensaje;

  /// true cuando el error es "registro duplicado" (restricción unique).
  final bool duplicado;

  const ExcepcionServicio(this.mensaje, {this.duplicado = false});

  @override
  String toString() => mensaje;
}

/// Traduce errores técnicos de Supabase/red a mensajes amigables en español.
/// Maneja con gracia el caso en que la tabla aún no exista (migración pendiente).
class UtilidadesServicio {
  UtilidadesServicio._();

  static ExcepcionServicio traducir(Object e, {String accion = 'completar la operación'}) {
    if (e is ExcepcionServicio) return e;
    final texto = e.toString().toLowerCase();

    if (e is PostgrestException) {
      final codigo = e.code ?? '';
      if (codigo == '23505') {
        return const ExcepcionServicio('Esta acción ya fue registrada.', duplicado: true);
      }
      if (codigo == '42P01' ||
          codigo == 'PGRST205' ||
          texto.contains('does not exist') ||
          texto.contains('could not find the table') ||
          texto.contains('schema cache')) {
        return const ExcepcionServicio(
          'Esta función aún no está disponible. Intenta de nuevo más tarde.',
        );
      }
    }
    if (texto.contains('duplicate key') || texto.contains('unique constraint')) {
      return const ExcepcionServicio('Esta acción ya fue registrada.', duplicado: true);
    }
    if (texto.contains('socketexception') ||
        texto.contains('network') ||
        texto.contains('connection') ||
        texto.contains('clientexception') ||
        texto.contains('timeout')) {
      return const ExcepcionServicio('Sin conexión. Revisa tu internet e intenta de nuevo.');
    }
    return ExcepcionServicio('No se pudo $accion. Intenta de nuevo.');
  }

  /// Fecha local dd/mm/aaaa.
  static String fecha(DateTime d) {
    final l = d.toLocal();
    return '${l.day.toString().padLeft(2, '0')}/${l.month.toString().padLeft(2, '0')}/${l.year}';
  }

  /// Hora local HH:mm.
  static String hora(DateTime d) {
    final l = d.toLocal();
    return '${l.hour.toString().padLeft(2, '0')}:${l.minute.toString().padLeft(2, '0')}';
  }

  /// Fecha y hora local.
  static String fechaHora(DateTime d) => '${fecha(d)} ${hora(d)}';

  /// Id del usuario autenticado, o null si es anónimo.
  static String? get idUsuario => Supabase.instance.client.auth.currentUser?.id;
}
