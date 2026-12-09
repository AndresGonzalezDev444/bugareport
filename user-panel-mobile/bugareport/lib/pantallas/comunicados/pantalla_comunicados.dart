import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:bugareport/config/tema_app.dart';
import 'package:bugareport/modelos/contenido_ciudadano.dart';
import 'package:bugareport/servicios/servicio_comunicados.dart';
import 'package:bugareport/servicios/utilidades_servicio.dart';
import 'package:bugareport/widgets/compartidos/estados_pantalla.dart';

/// Comunicados oficiales de la Alcaldía (HU10). Destacados primero.
class PantallaComunicados extends StatefulWidget {
  const PantallaComunicados({super.key});

  @override
  State<PantallaComunicados> createState() => _EstadoPantallaComunicados();
}

class _EstadoPantallaComunicados extends State<PantallaComunicados> {
  List<Comunicado> _items = [];
  bool _cargando = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _cargar();
  }

  Future<void> _cargar() async {
    setState(() {
      _cargando = true;
      _error = null;
    });
    try {
      final datos = await ServicioComunicados.instancia.obtenerVigentes();
      if (mounted) setState(() => _items = datos);
    } on ExcepcionServicio catch (e) {
      if (mounted) setState(() => _error = e.mensaje);
    } catch (_) {
      if (mounted) setState(() => _error = 'No se pudieron cargar los comunicados.');
    } finally {
      if (mounted) setState(() => _cargando = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ColoresApp.fondo,
      appBar: appBarBuga(context, 'Comunicados'),
      body: _cargando
          ? const Center(child: CircularProgressIndicator(color: ColoresApp.primario))
          : _error != null
              ? VistaEstado(
                  icono: Icons.cloud_off_outlined,
                  titulo: 'No pudimos cargar la información',
                  mensaje: _error,
                  textoAccion: 'Reintentar',
                  alAccion: _cargar,
                )
              : RefreshIndicator(
                  color: ColoresApp.primario,
                  onRefresh: _cargar,
                  child: _items.isEmpty
                      ? ListView(children: const [
                          SizedBox(height: 80),
                          VistaEstado(
                            icono: Icons.campaign_outlined,
                            titulo: 'Sin comunicados por ahora',
                            mensaje: 'Aquí aparecerán los avisos oficiales de la Alcaldía.',
                          ),
                        ])
                      : ListView.separated(
                          padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
                          itemCount: _items.length,
                          separatorBuilder: (_, _) => const SizedBox(height: 12),
                          itemBuilder: (_, i) => _TarjetaComunicado(item: _items[i]),
                        ),
                ),
    );
  }
}

class _TarjetaComunicado extends StatelessWidget {
  final Comunicado item;
  const _TarjetaComunicado({required this.item});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: decoracionTarjeta(
        borde: item.destacado ? ColoresApp.primario.withValues(alpha: 0.5) : null,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              if (item.destacado)
                Container(
                  margin: const EdgeInsets.only(right: 8),
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: ColoresApp.primario,
                    borderRadius: BorderRadius.circular(9999),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.star, size: 12, color: Colors.white),
                      const SizedBox(width: 4),
                      Text(
                        'Destacado',
                        style: GoogleFonts.inter(
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                          color: Colors.white,
                        ),
                      ),
                    ],
                  ),
                ),
              Expanded(
                child: Text(
                  UtilidadesServicio.fecha(item.publicadoEn),
                  style: GoogleFonts.inter(fontSize: 11, color: ColoresApp.contorno),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            item.titulo,
            style: GoogleFonts.montserrat(
              fontSize: 15,
              fontWeight: FontWeight.w700,
              color: ColoresApp.sobreSuperficie,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            item.cuerpo,
            style: GoogleFonts.inter(fontSize: 13, color: ColoresApp.sobreSuperficieVariante),
          ),
        ],
      ),
    );
  }
}
