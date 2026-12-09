import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:bugareport/config/tema_app.dart';
import 'package:bugareport/modelos/contenido_ciudadano.dart';
import 'package:bugareport/servicios/servicio_intervenciones.dart';
import 'package:bugareport/servicios/utilidades_servicio.dart';
import 'package:bugareport/widgets/compartidos/estados_pantalla.dart';

/// Intervenciones urbanas vigentes (HU9).
class PantallaIntervenciones extends StatefulWidget {
  const PantallaIntervenciones({super.key});

  @override
  State<PantallaIntervenciones> createState() => _EstadoPantallaIntervenciones();
}

class _EstadoPantallaIntervenciones extends State<PantallaIntervenciones> {
  List<Intervencion> _items = [];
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
      final datos = await ServicioIntervenciones.instancia.obtenerVigentes();
      if (mounted) setState(() => _items = datos);
      // Avisos locales de intervenciones nuevas (nunca lanza).
      ServicioIntervenciones.instancia.revisarNuevas(vigentesPrecargadas: datos);
    } on ExcepcionServicio catch (e) {
      if (mounted) setState(() => _error = e.mensaje);
    } catch (_) {
      if (mounted) setState(() => _error = 'No se pudieron cargar las intervenciones.');
    } finally {
      if (mounted) setState(() => _cargando = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ColoresApp.fondo,
      appBar: appBarBuga(context, 'Intervenciones urbanas'),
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
                            icono: Icons.construction_outlined,
                            titulo: 'Sin intervenciones vigentes',
                            mensaje: 'Cuando haya obras o cierres programados los verás aquí.',
                          ),
                        ])
                      : ListView.separated(
                          padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
                          itemCount: _items.length,
                          separatorBuilder: (_, _) => const SizedBox(height: 12),
                          itemBuilder: (_, i) => _TarjetaIntervencion(item: _items[i]),
                        ),
                ),
    );
  }
}

class _TarjetaIntervencion extends StatelessWidget {
  final Intervencion item;
  const _TarjetaIntervencion({required this.item});

  IconData get _icono {
    switch (item.tipo) {
      case 'cierre_vial':
        return Icons.block_outlined;
      case 'obra':
        return Icons.engineering_outlined;
      case 'mantenimiento':
        return Icons.build_outlined;
      default:
        return Icons.info_outline;
    }
  }

  @override
  Widget build(BuildContext context) {
    final enCurso = item.enCurso;
    final colorChip = enCurso ? ColoresApp.terciario : ColoresApp.secundario;
    final fondoChip = enCurso ? ColoresApp.terciarioClaro : ColoresApp.secundarioClaro;
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: decoracionTarjeta(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(_icono, size: 18, color: ColoresApp.primario),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  item.etiquetaTipo,
                  style: GoogleFonts.inter(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: ColoresApp.primarioOscuro,
                  ),
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: fondoChip,
                  borderRadius: BorderRadius.circular(9999),
                ),
                child: Text(
                  enCurso ? 'En curso' : 'Próxima',
                  style: GoogleFonts.inter(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    color: colorChip,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            item.titulo,
            style: GoogleFonts.montserrat(
              fontSize: 15,
              fontWeight: FontWeight.w700,
              color: ColoresApp.sobreSuperficie,
            ),
          ),
          if (item.descripcion != null && item.descripcion!.trim().isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              item.descripcion!,
              style: GoogleFonts.inter(fontSize: 13, color: ColoresApp.sobreSuperficieVariante),
            ),
          ],
          const SizedBox(height: 12),
          _fila(Icons.place_outlined, 'Sector: ${item.sector}'),
          const SizedBox(height: 6),
          _fila(
            Icons.event_outlined,
            '${UtilidadesServicio.fecha(item.inicio)} - ${UtilidadesServicio.fecha(item.fin)}',
          ),
          const SizedBox(height: 6),
          _fila(
            Icons.schedule_outlined,
            'Horario: ${UtilidadesServicio.hora(item.inicio)} a ${UtilidadesServicio.hora(item.fin)}',
          ),
        ],
      ),
    );
  }

  Widget _fila(IconData icono, String texto) => Row(
        children: [
          Icon(icono, size: 15, color: ColoresApp.contorno),
          const SizedBox(width: 6),
          Expanded(
            child: Text(texto, style: GoogleFonts.inter(fontSize: 12, color: ColoresApp.sobreSuperficie)),
          ),
        ],
      );
}
