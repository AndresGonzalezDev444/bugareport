import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:bugareport/servicios/servicio_comunicados.dart';
import 'package:bugareport/servicios/servicio_incidentes.dart';
import 'package:bugareport/servicios/servicio_intervenciones.dart';
import 'package:bugareport/modelos/contenido_ciudadano.dart';
import 'package:bugareport/modelos/incidente.dart';
import 'package:bugareport/pantallas/mapa/pantalla_mapa.dart';
import 'package:bugareport/config/rutas_app.dart';
import 'widgets/barra_superior.dart';
import 'widgets/seccion_bienvenida.dart';
import 'widgets/banner_comunicado.dart';
import 'widgets/tarjeta_mapa.dart';
import 'widgets/boton_reportar.dart';
import 'widgets/cuadricula_acciones.dart';
import 'widgets/seccion_categorias.dart';
import 'widgets/seccion_servicios_ciudadanos.dart';
import 'widgets/barra_emergencia.dart';
import 'widgets/barra_navegacion.dart';

/// Pantalla principal de la app ciudadana BugaReport.
/// Muestra un mapa OSM en vivo con incidentes de Supabase (estilo Waze),
/// cuadrícula de acciones rápidas, categorías y barra de emergencia.
class PantallaInicio extends StatefulWidget {
  const PantallaInicio({super.key});

  @override
  State<PantallaInicio> createState() => _EstadoPantallaInicio();
}

class _EstadoPantallaInicio extends State<PantallaInicio> {
  final _servicioIncidentes = ServicioIncidentes();
  late final Stream<List<Incidente>> _streamIncidentes;
  Comunicado? _comunicadoDestacado;
  int _indiceNavActual = 0;

  @override
  void initState() {
    super.initState();
    _streamIncidentes = _servicioIncidentes.transmitirIncidentesActivos();
    // Barra de estado transparente para sensación inmersiva
    SystemChrome.setSystemUIOverlayStyle(
      const SystemUiOverlayStyle(
        statusBarColor: Colors.transparent,
        statusBarIconBrightness: Brightness.dark,
      ),
    );
    _cargarContenidoCiudadano();
  }

  Future<void> _cargarContenidoCiudadano() async {
    // HU9: notificar localmente intervenciones urbanas nuevas (prioriza sectores del usuario).
    ServicioIntervenciones.instancia.revisarNuevas();
    // HU10: cargar comunicado destacado más reciente para el banner compacto.
    final destacado = await ServicioComunicados.instancia.obtenerDestacado();
    if (mounted && destacado != null) {
      setState(() => _comunicadoDestacado = destacado);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Stack(
        children: [
          // ── Contenido principal desplazable ──
          _construirCuerpoDesplazable(),

          // ── Barra superior fija (flota sobre el scroll) ──
          const Positioned(
            top: 0,
            left: 0,
            right: 0,
            child: BarraSuperior(),
          ),

          // ── Barra de navegación fija inferior ──
          Positioned(
            bottom: 0,
            left: 0,
            right: 0,
            child: BarraNavegacion(
              indiceSelecionado: _indiceNavActual,
              alCambiarPestana: (indice) {
                if (indice == 1) {
                  Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const PantallaMapa()),
                  );
                } else if (indice == 2) {
                  // Pestaña Reportar → formulario de nuevo reporte
                  Navigator.of(context).pushNamed(RutasApp.nuevoReporte);
                } else if (indice == 4) {
                  // Pestaña Perfil → pantalla de ajustes
                  Navigator.of(context).pushNamed(RutasApp.ajustes);
                } else {
                  setState(() => _indiceNavActual = indice);
                }
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _construirCuerpoDesplazable() {
    return StreamBuilder<List<Incidente>>(
      // Stream en tiempo real de Supabase — los incidentes nuevos aparecen al instante
      stream: _streamIncidentes,
      builder: (context, instantanea) {
        final incidentes = instantanea.data ?? [];

        return SingleChildScrollView(
          padding: const EdgeInsets.only(bottom: 112),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Espaciador para la BarraSuperior fija (~64px)
              const SizedBox(height: 64),

              // ── Todas las secciones con padding uniforme ──
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // 1. Bienvenida
                    const SeccionBienvenida(),

                    // 1b. Comunicado destacado más reciente (HU10)
                    if (_comunicadoDestacado != null) ...[
                      const SizedBox(height: 14),
                      BannerComunicado(comunicado: _comunicadoDestacado!),
                    ],

                    const SizedBox(height: 20),

                    // 2. Mapa OSM con incidentes en vivo desde Supabase
                    TarjetaMapa(incidentes: incidentes),

                    const SizedBox(height: 20),

                    // 3. Botón hero "Reportar Incidente"
                    BotonReportar(
                      alTocar: () => Navigator.of(context).pushNamed(RutasApp.nuevoReporte),
                    ),

                    const SizedBox(height: 12),

                    // 4. Cuadrícula de acciones (Mis Reportes + Borradores)
                    CuadriculaAcciones(
                      servicioIncidentes: _servicioIncidentes,
                    ),

                    const SizedBox(height: 20),

                    // 5. Categorías con desplazamiento horizontal
                    SeccionCategorias(
                      alSeleccionarCategoria: (clave) {
                        Navigator.of(context).pushNamed(
                          RutasApp.nuevoReporte,
                          arguments: {'categoria': clave},
                        );
                      },
                    ),

                    const SizedBox(height: 20),

                    // 5b. Servicios ciudadanos (Comunicados, Intervenciones, PQRS, Ayuda)
                    const SeccionServiciosCiudadanos(),

                    const SizedBox(height: 24),

                    // 6. Barra de emergencia
                    const BarraEmergencia(),

                    const SizedBox(height: 16),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}
