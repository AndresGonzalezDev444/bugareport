import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:bugareport/config/tema_app.dart';

/// AppBar simple y consistente para las pantallas secundarias.
PreferredSizeWidget appBarBuga(BuildContext context, String titulo, {PreferredSizeWidget? bottom}) {
  return AppBar(
    backgroundColor: ColoresApp.fondo,
    surfaceTintColor: Colors.transparent,
    elevation: 0,
    leading: IconButton(
      icon: const Icon(Icons.arrow_back_ios_new, size: 18),
      color: ColoresApp.primario,
      onPressed: () => Navigator.of(context).maybePop(),
    ),
    title: Text(
      titulo,
      style: GoogleFonts.montserrat(
        fontSize: 17,
        fontWeight: FontWeight.w700,
        color: ColoresApp.primario,
      ),
    ),
    bottom: bottom,
  );
}

/// Vista centrada para estados vacíos, de error o de aviso.
class VistaEstado extends StatelessWidget {
  final IconData icono;
  final String titulo;
  final String? mensaje;
  final String? textoAccion;
  final VoidCallback? alAccion;

  const VistaEstado({
    super.key,
    required this.icono,
    required this.titulo,
    this.mensaje,
    this.textoAccion,
    this.alAccion,
  });

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icono, size: 52, color: ColoresApp.contorno.withValues(alpha: 0.6)),
            const SizedBox(height: 12),
            Text(
              titulo,
              textAlign: TextAlign.center,
              style: GoogleFonts.montserrat(
                fontSize: 15,
                fontWeight: FontWeight.w700,
                color: ColoresApp.sobreSuperficie,
              ),
            ),
            if (mensaje != null) ...[
              const SizedBox(height: 6),
              Text(
                mensaje!,
                textAlign: TextAlign.center,
                style: GoogleFonts.inter(fontSize: 13, color: ColoresApp.sobreSuperficieVariante),
              ),
            ],
            if (textoAccion != null && alAccion != null) ...[
              const SizedBox(height: 16),
              FilledButton(
                style: FilledButton.styleFrom(backgroundColor: ColoresApp.primario),
                onPressed: alAccion,
                child: Text(textoAccion!),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// Decoración de tarjeta blanca usada en las listas nuevas.
BoxDecoration decoracionTarjeta({Color? borde}) => BoxDecoration(
      color: ColoresApp.superficie,
      borderRadius: BorderRadius.circular(16),
      border: borde == null ? null : Border.all(color: borde),
      boxShadow: [
        BoxShadow(
          color: Colors.black.withValues(alpha: 0.07),
          blurRadius: 8,
          offset: const Offset(0, 2),
        ),
      ],
    );

/// Muestra un SnackBar flotante con el estilo de la app.
void mostrarAviso(BuildContext context, String mensaje, {bool error = false}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        content: Text(mensaje, style: GoogleFonts.inter(fontSize: 13)),
        backgroundColor: error ? ColoresApp.error : ColoresApp.terciario,
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        margin: const EdgeInsets.all(16),
      ),
    );
}
