import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:bugareport/config/rutas_app.dart';
import 'package:bugareport/config/tema_app.dart';

/// Accesos compactos a los servicios ciudadanos del Sprint 3 en la pantalla de inicio.
class SeccionServiciosCiudadanos extends StatelessWidget {
  const SeccionServiciosCiudadanos({super.key});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Atención ciudadana',
          style: GoogleFonts.montserrat(
            fontSize: 16,
            fontWeight: FontWeight.w700,
            color: ColoresApp.sobreSuperficie,
          ),
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: _TarjetaAcceso(
                icono: Icons.campaign_outlined,
                colorIcono: ColoresApp.primario,
                fondoIcono: ColoresApp.primarioClaro,
                titulo: 'Comunicados',
                subtitulo: 'Avisos oficiales',
                alTocar: () =>
                    Navigator.of(context).pushNamed(RutasApp.comunicados),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _TarjetaAcceso(
                icono: Icons.construction_outlined,
                colorIcono: ColoresApp.secundario,
                fondoIcono: ColoresApp.secundarioClaro,
                titulo: 'Intervenciones',
                subtitulo: 'Obras y cierres',
                alTocar: () =>
                    Navigator.of(context).pushNamed(RutasApp.intervenciones),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: _TarjetaAcceso(
                icono: Icons.forum_outlined,
                colorIcono: ColoresApp.serviciosPublicos,
                fondoIcono: const Color(0xFFDCE9F7),
                titulo: 'Peticiones y reclamos',
                subtitulo: 'Radicar PQRS',
                alTocar: () =>
                    Navigator.of(context).pushNamed(RutasApp.solicitudes),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: _TarjetaAcceso(
                icono: Icons.help_outline,
                colorIcono: ColoresApp.terciario,
                fondoIcono: ColoresApp.terciarioClaro,
                titulo: 'Ayuda y soporte',
                subtitulo: 'Guía sin conexión',
                alTocar: () => Navigator.of(context).pushNamed(RutasApp.ayuda),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _TarjetaAcceso extends StatelessWidget {
  final IconData icono;
  final Color colorIcono;
  final Color fondoIcono;
  final String titulo;
  final String subtitulo;
  final VoidCallback alTocar;

  const _TarjetaAcceso({
    required this.icono,
    required this.colorIcono,
    required this.fondoIcono,
    required this.titulo,
    required this.subtitulo,
    required this.alTocar,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: alTocar,
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: ColoresApp.superficie,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: ColoresApp.bordeClaro),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.04),
              blurRadius: 4,
              offset: const Offset(0, 1),
            ),
          ],
        ),
        child: Row(
          children: [
            Container(
              width: 36,
              height: 36,
              decoration: BoxDecoration(
                color: fondoIcono.withValues(alpha: 0.7),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Icon(icono, size: 19, color: colorIcono),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    titulo,
                    style: GoogleFonts.inter(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: ColoresApp.sobreSuperficie,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  Text(
                    subtitulo,
                    style: GoogleFonts.inter(
                      fontSize: 11,
                      color: ColoresApp.sobreSuperficieVariante,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
