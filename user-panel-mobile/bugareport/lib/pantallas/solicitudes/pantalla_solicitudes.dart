import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:bugareport/config/rutas_app.dart';
import 'package:bugareport/config/tema_app.dart';
import 'package:bugareport/modelos/contenido_ciudadano.dart';
import 'package:bugareport/servicios/servicio_solicitudes.dart';
import 'package:bugareport/servicios/utilidades_servicio.dart';
import 'package:bugareport/widgets/compartidos/estados_pantalla.dart';

/// Pantalla de Peticiones, Quejas, Reclamos y Sugerencias (HU12).
/// Dos pestañas: "Nueva solicitud" y "Mis solicitudes".
class PantallaSolicitudes extends StatefulWidget {
  const PantallaSolicitudes({super.key});

  @override
  State<PantallaSolicitudes> createState() => _EstadoPantallaSolicitudes();
}

class _EstadoPantallaSolicitudes extends State<PantallaSolicitudes>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;
  final _claveForm = GlobalKey<FormState>();
  final _ctrlAsunto = TextEditingController();
  final _ctrlDescripcion = TextEditingController();

  String _tipoSeleccionado = 'peticion';
  bool _enviando = false;

  List<Solicitud> _solicitudes = [];
  bool _cargandoLista = true;
  String? _errorLista;

  static const _tipos = [
    ('peticion', 'Petición', Icons.description_outlined),
    ('queja', 'Queja', Icons.report_problem_outlined),
    ('reclamo', 'Reclamo', Icons.gavel_outlined),
    ('sugerencia', 'Sugerencia', Icons.lightbulb_outline),
  ];

  bool get _estaAutenticado => UtilidadesServicio.idUsuario != null;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
    if (_estaAutenticado) {
      _cargarSolicitudes();
    } else {
      _cargandoLista = false;
    }
  }

  @override
  void dispose() {
    _tabController.dispose();
    _ctrlAsunto.dispose();
    _ctrlDescripcion.dispose();
    super.dispose();
  }

  Future<void> _cargarSolicitudes() async {
    if (!_estaAutenticado) {
      if (mounted) {
        setState(() {
          _solicitudes = [];
          _cargandoLista = false;
          _errorLista = null;
        });
      }
      return;
    }

    setState(() {
      _cargandoLista = true;
      _errorLista = null;
    });
    try {
      final datos = await ServicioSolicitudes.instancia.obtenerMias();
      if (mounted) setState(() => _solicitudes = datos);
    } on ExcepcionServicio catch (e) {
      if (mounted) setState(() => _errorLista = e.mensaje);
    } catch (_) {
      if (mounted) {
        setState(() => _errorLista = 'No se pudieron cargar tus solicitudes.');
      }
    } finally {
      if (mounted) setState(() => _cargandoLista = false);
    }
  }

  Future<void> _enviarSolicitud() async {
    if (!(_claveForm.currentState?.validate() ?? false)) return;
    if (!_estaAutenticado) {
      mostrarAviso(context, 'Inicia sesión para radicar solicitudes.', error: true);
      return;
    }

    setState(() => _enviando = true);
    try {
      await ServicioSolicitudes.instancia.crear(
        tipo: _tipoSeleccionado,
        asunto: _ctrlAsunto.text.trim(),
        descripcion: _ctrlDescripcion.text.trim(),
      );
      if (!mounted) return;
      _ctrlAsunto.clear();
      _ctrlDescripcion.clear();
      setState(() => _tipoSeleccionado = 'peticion');
      mostrarAviso(context, 'Tu solicitud fue radicada correctamente.');
      await _cargarSolicitudes();
      if (mounted) _tabController.animateTo(1);
    } on ExcepcionServicio catch (e) {
      if (mounted) mostrarAviso(context, e.mensaje, error: true);
    } catch (_) {
      if (mounted) {
        mostrarAviso(
          context,
          'No se pudo enviar tu solicitud. Intenta de nuevo.',
          error: true,
        );
      }
    } finally {
      if (mounted) setState(() => _enviando = false);
    }
  }

  Future<void> _irALogin() async {
    await Navigator.of(context).pushNamed(RutasApp.login);
    if (!mounted) return;
    setState(() {});
    if (_estaAutenticado) {
      _cargarSolicitudes();
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_estaAutenticado) {
      return Scaffold(
        backgroundColor: ColoresApp.fondo,
        appBar: appBarBuga(context, 'Peticiones y reclamos'),
        body: VistaEstado(
          icono: Icons.lock_outline,
          titulo: 'Inicia sesión para radicar solicitudes',
          mensaje:
              'Ingresa con tu cuenta ciudadana para radicar peticiones, quejas, reclamos o sugerencias y consultar las respuestas de la Alcaldía.',
          textoAccion: 'Iniciar sesión',
          alAccion: _irALogin,
        ),
      );
    }

    return Scaffold(
      backgroundColor: ColoresApp.fondo,
      appBar: appBarBuga(
        context,
        'Peticiones y reclamos',
        bottom: TabBar(
          controller: _tabController,
          labelColor: ColoresApp.primario,
          unselectedLabelColor: ColoresApp.sobreSuperficieVariante,
          indicatorColor: ColoresApp.primario,
          labelStyle: GoogleFonts.inter(
            fontSize: 13,
            fontWeight: FontWeight.w700,
          ),
          unselectedLabelStyle: GoogleFonts.inter(
            fontSize: 13,
            fontWeight: FontWeight.w500,
          ),
          tabs: const [
            Tab(text: 'Nueva solicitud'),
            Tab(text: 'Mis solicitudes'),
          ],
        ),
      ),
      body: TabBarView(
        controller: _tabController,
        children: [
          _construirTabFormulario(),
          _construirTabLista(),
        ],
      ),
    );
  }

  Widget _construirTabFormulario() {
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
      child: Form(
        key: _claveForm,
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: decoracionTarjeta(),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Tipo de solicitud',
                style: GoogleFonts.montserrat(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: ColoresApp.sobreSuperficie,
                ),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: _tipos.map((t) {
                  final (clave, etiqueta, icono) = t;
                  final activo = _tipoSeleccionado == clave;
                  return ChoiceChip(
                    selected: activo,
                    onSelected: (_) => setState(() => _tipoSeleccionado = clave),
                    avatar: Icon(
                      icono,
                      size: 16,
                      color: activo
                          ? Colors.white
                          : ColoresApp.sobreSuperficieVariante,
                    ),
                    label: Text(
                      etiqueta,
                      style: GoogleFonts.inter(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: activo
                            ? Colors.white
                            : ColoresApp.sobreSuperficie,
                      ),
                    ),
                    selectedColor: ColoresApp.primario,
                    backgroundColor: ColoresApp.superficieTenue,
                    showCheckmark: false,
                    side: BorderSide(
                      color: activo
                          ? ColoresApp.primario
                          : ColoresApp.bordeClaro,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  );
                }).toList(),
              ),
              const SizedBox(height: 18),
              Text(
                'Asunto',
                style: GoogleFonts.inter(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: ColoresApp.sobreSuperficie,
                ),
              ),
              const SizedBox(height: 6),
              TextFormField(
                controller: _ctrlAsunto,
                maxLength: 120,
                textInputAction: TextInputAction.next,
                style: GoogleFonts.inter(
                  fontSize: 13,
                  color: ColoresApp.sobreSuperficie,
                ),
                decoration: _decoracionCampo(
                  'Resume brevemente tu solicitud',
                ),
                validator: (v) {
                  final t = v?.trim() ?? '';
                  if (t.length < 5) {
                    return 'Escribe un asunto de al menos 5 caracteres.';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 12),
              Text(
                'Descripción detallada',
                style: GoogleFonts.inter(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: ColoresApp.sobreSuperficie,
                ),
              ),
              const SizedBox(height: 6),
              TextFormField(
                controller: _ctrlDescripcion,
                maxLines: 5,
                maxLength: 1000,
                style: GoogleFonts.inter(
                  fontSize: 13,
                  color: ColoresApp.sobreSuperficie,
                ),
                decoration: _decoracionCampo(
                  'Incluye fechas, dirección o detalles relevantes para atender tu caso.',
                ),
                validator: (v) {
                  final t = v?.trim() ?? '';
                  if (t.length < 15) {
                    return 'Describe tu solicitud con al menos 15 caracteres.';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 18),
              SizedBox(
                width: double.infinity,
                height: 48,
                child: FilledButton.icon(
                  style: FilledButton.styleFrom(
                    backgroundColor: ColoresApp.primario,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                  onPressed: _enviando ? null : _enviarSolicitud,
                  icon: _enviando
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : const Icon(Icons.send_outlined, size: 18),
                  label: Text(
                    _enviando ? 'Enviando solicitud...' : 'Radicar solicitud',
                    style: GoogleFonts.montserrat(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _construirTabLista() {
    if (_cargandoLista) {
      return const Center(
        child: CircularProgressIndicator(color: ColoresApp.primario),
      );
    }
    if (_errorLista != null) {
      return VistaEstado(
        icono: Icons.cloud_off_outlined,
        titulo: 'No pudimos cargar tus solicitudes',
        mensaje: _errorLista,
        textoAccion: 'Reintentar',
        alAccion: _cargarSolicitudes,
      );
    }

    return RefreshIndicator(
      color: ColoresApp.primario,
      onRefresh: _cargarSolicitudes,
      child: _solicitudes.isEmpty
          ? ListView(
              children: [
                const SizedBox(height: 60),
                VistaEstado(
                  icono: Icons.inbox_outlined,
                  titulo: 'Aún no tienes solicitudes',
                  mensaje:
                      'Cuando radiques una petición, queja, reclamo o sugerencia aparecerá aquí con su estado y respuestas.',
                  textoAccion: 'Crear nueva solicitud',
                  alAccion: () => _tabController.animateTo(0),
                ),
              ],
            )
          : ListView.separated(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
              itemCount: _solicitudes.length,
              separatorBuilder: (_, _) => const SizedBox(height: 12),
              itemBuilder: (_, i) => _TarjetaSolicitud(solicitud: _solicitudes[i]),
            ),
    );
  }

  InputDecoration _decoracionCampo(String hint) {
    return InputDecoration(
      hintText: hint,
      hintStyle: GoogleFonts.inter(
        fontSize: 13,
        color: ColoresApp.contorno,
      ),
      filled: true,
      fillColor: ColoresApp.fondo,
      contentPadding: const EdgeInsets.all(14),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: ColoresApp.bordeClaro),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: ColoresApp.bordeClaro),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: ColoresApp.primario, width: 1.5),
      ),
    );
  }
}

class _TarjetaSolicitud extends StatelessWidget {
  final Solicitud solicitud;
  const _TarjetaSolicitud({required this.solicitud});

  (Color, Color) _coloresEstado(String estado) {
    switch (estado) {
      case 'en_revision':
        return (ColoresApp.secundario, ColoresApp.secundarioClaro);
      case 'respondida':
        return (ColoresApp.terciarioOscuro, ColoresApp.terciarioClaro);
      case 'cerrada':
        return (ColoresApp.sobreSuperficieVariante, ColoresApp.superficieTenue);
      default:
        return (ColoresApp.primarioOscuro, ColoresApp.primarioClaro);
    }
  }

  @override
  Widget build(BuildContext context) {
    final (textoEstado, fondoEstado) = _coloresEstado(solicitud.estado);
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: decoracionTarjeta(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: ColoresApp.superficieTenue,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  Solicitud.etiquetaTipo(solicitud.tipo),
                  style: GoogleFonts.inter(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    color: ColoresApp.sobreSuperficie,
                  ),
                ),
              ),
              const Spacer(),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: fondoEstado,
                  borderRadius: BorderRadius.circular(9999),
                ),
                child: Text(
                  solicitud.etiquetaEstado,
                  style: GoogleFonts.inter(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    color: textoEstado,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            solicitud.asunto,
            style: GoogleFonts.montserrat(
              fontSize: 15,
              fontWeight: FontWeight.w700,
              color: ColoresApp.sobreSuperficie,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            'Radicada el ${UtilidadesServicio.fechaHora(solicitud.creadoEn)}',
            style: GoogleFonts.inter(fontSize: 11, color: ColoresApp.contorno),
          ),
          const SizedBox(height: 8),
          Text(
            solicitud.descripcion,
            style: GoogleFonts.inter(
              fontSize: 13,
              color: ColoresApp.sobreSuperficieVariante,
              height: 1.45,
            ),
          ),
          const SizedBox(height: 12),
          if (solicitud.respuestas.isEmpty)
            Row(
              children: [
                const Icon(
                  Icons.schedule_outlined,
                  size: 14,
                  color: ColoresApp.contorno,
                ),
                const SizedBox(width: 6),
                Text(
                  'En espera de respuesta institucional.',
                  style: GoogleFonts.inter(
                    fontSize: 12,
                    color: ColoresApp.contorno,
                  ),
                ),
              ],
            )
          else
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: ColoresApp.terciarioClaro.withValues(alpha: 0.3),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: ColoresApp.terciarioClaro,
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(
                        Icons.mark_chat_read_outlined,
                        size: 15,
                        color: ColoresApp.terciarioOscuro,
                      ),
                      const SizedBox(width: 6),
                      Text(
                        'Respuestas de la Alcaldía',
                        style: GoogleFonts.inter(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: ColoresApp.terciarioOscuro,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  ...solicitud.respuestas.map(
                    (r) => Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            r.nota,
                            style: GoogleFonts.inter(
                              fontSize: 12,
                              color: ColoresApp.sobreSuperficie,
                              height: 1.4,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '${(r.autor != null && r.autor!.trim().isNotEmpty) ? '${r.autor} · ' : ''}${UtilidadesServicio.fechaHora(r.creadoEn)}',
                            style: GoogleFonts.inter(
                              fontSize: 10,
                              color: ColoresApp.sobreSuperficieVariante,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
