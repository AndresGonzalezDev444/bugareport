import 'dart:io';
import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:image_picker/image_picker.dart';
import 'package:bugareport/config/tema_app.dart';
import 'package:bugareport/modelos/contenido_ciudadano.dart';
import 'package:bugareport/servicios/servicio_almacenamiento.dart';
import 'package:bugareport/servicios/servicio_post_resolucion.dart';
import 'package:bugareport/servicios/utilidades_servicio.dart';
import 'package:bugareport/widgets/compartidos/estados_pantalla.dart';

/// Sección post-resolución para incidentes con estado 'resuelto':
/// - HU7: Calificación ciudadana (1-5 estrellas + comentario opcional, sin duplicados).
/// - HU8: Solicitud de reapertura (justificación >= 15 chars + fotos de evidencia opcionales).
class AccionesPostResolucion extends StatelessWidget {
  final String idIncidente;
  final String tituloIncidente;
  final CalificacionIncidente? calificacion;
  final SolicitudReapertura? reapertura;
  final ValueChanged<CalificacionIncidente> alCalificar;
  final ValueChanged<SolicitudReapertura> alSolicitarReapertura;
  final VoidCallback alRecargar;

  const AccionesPostResolucion({
    super.key,
    required this.idIncidente,
    required this.tituloIncidente,
    this.calificacion,
    this.reapertura,
    required this.alCalificar,
    required this.alSolicitarReapertura,
    required this.alRecargar,
  });

  @override
  Widget build(BuildContext context) {
    final puedePedirReapertura =
        reapertura == null || reapertura!.estado == 'rechazada';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Divider(height: 20, color: Color(0xFFECEEF5)),

        // ── HU7: Calificación guardada o botón para calificar ──
        if (calificacion != null)
          _ResumenCalificacion(calificacion: calificacion!)
        else
          SizedBox(
            width: double.infinity,
            child: OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                foregroundColor: ColoresApp.terciarioOscuro,
                backgroundColor: ColoresApp.terciarioClaro.withValues(alpha: 0.35),
                side: const BorderSide(color: ColoresApp.terciarioClaro),
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
              onPressed: () => _abrirHojaCalificacion(context),
              icon: const Icon(Icons.star_outline, size: 18),
              label: Text(
                'Calificar atención',
                style: GoogleFonts.inter(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ),

        const SizedBox(height: 10),

        // ── HU8: Estado de solicitud de reapertura si ya existe ──
        if (reapertura != null) ...[
          _ResumenReapertura(reapertura: reapertura!),
          if (puedePedirReapertura) const SizedBox(height: 8),
        ],

        // ── HU8: Botón solicitar reapertura (bloqueado si hay una pendiente o aprobada) ──
        if (puedePedirReapertura)
          SizedBox(
            width: double.infinity,
            child: OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                foregroundColor: ColoresApp.secundario,
                backgroundColor: ColoresApp.secundarioClaro.withValues(alpha: 0.35),
                side: const BorderSide(color: ColoresApp.secundarioClaro),
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
              onPressed: () => _abrirHojaReapertura(context),
              icon: const Icon(Icons.replay_outlined, size: 18),
              label: Text(
                reapertura == null
                    ? 'Solicitar reapertura'
                    : 'Solicitar nueva reapertura',
                style: GoogleFonts.inter(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ),
      ],
    );
  }

  Future<void> _abrirHojaCalificacion(BuildContext context) async {
    final resultado = await showModalBottomSheet<CalificacionIncidente>(
      context: context,
      isScrollControlled: true,
      backgroundColor: ColoresApp.superficie,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (_) => _HojaCalificacion(
        idIncidente: idIncidente,
        tituloIncidente: tituloIncidente,
        alDuplicado: alRecargar,
      ),
    );
    if (resultado != null) {
      alCalificar(resultado);
    }
  }

  Future<void> _abrirHojaReapertura(BuildContext context) async {
    final resultado = await showModalBottomSheet<SolicitudReapertura>(
      context: context,
      isScrollControlled: true,
      backgroundColor: ColoresApp.superficie,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (_) => _HojaReapertura(
        idIncidente: idIncidente,
        tituloIncidente: tituloIncidente,
        alDuplicado: alRecargar,
      ),
    );
    if (resultado != null) {
      alSolicitarReapertura(resultado);
    }
  }
}

class _ResumenCalificacion extends StatelessWidget {
  final CalificacionIncidente calificacion;
  const _ResumenCalificacion({required this.calificacion});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: ColoresApp.terciarioClaro.withValues(alpha: 0.28),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: ColoresApp.terciarioClaro),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(
                'Tu calificación',
                style: GoogleFonts.inter(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: ColoresApp.terciarioOscuro,
                ),
              ),
              const Spacer(),
              Row(
                mainAxisSize: MainAxisSize.min,
                children: List.generate(5, (index) {
                  final llena = index < calificacion.estrellas;
                  return Icon(
                    llena ? Icons.star : Icons.star_border,
                    size: 16,
                    color: llena ? ColoresApp.advertencia : ColoresApp.contorno,
                  );
                }),
              ),
              const SizedBox(width: 6),
              Text(
                '${calificacion.estrellas}/5',
                style: GoogleFonts.inter(
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                  color: ColoresApp.terciarioOscuro,
                ),
              ),
            ],
          ),
          if (calificacion.comentario != null &&
              calificacion.comentario!.trim().isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              calificacion.comentario!,
              style: GoogleFonts.inter(
                fontSize: 12,
                color: ColoresApp.sobreSuperficieVariante,
                height: 1.4,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _ResumenReapertura extends StatelessWidget {
  final SolicitudReapertura reapertura;
  const _ResumenReapertura({required this.reapertura});

  (String, IconData, Color, Color) _estilo(String estado) {
    switch (estado) {
      case 'aprobada':
        return (
          'Reapertura aprobada',
          Icons.check_circle_outline,
          ColoresApp.terciarioOscuro,
          ColoresApp.terciarioClaro,
        );
      case 'rechazada':
        return (
          'Reapertura rechazada',
          Icons.cancel_outlined,
          ColoresApp.error,
          ColoresApp.emergenciaFondo,
        );
      default:
        return (
          'Reapertura pendiente',
          Icons.hourglass_top_outlined,
          ColoresApp.secundario,
          ColoresApp.secundarioClaro,
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final (etiqueta, icono, textoColor, fondoColor) = _estilo(reapertura.estado);
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: fondoColor.withValues(alpha: 0.45),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: fondoColor),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icono, size: 16, color: textoColor),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  etiqueta,
                  style: GoogleFonts.inter(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: textoColor,
                  ),
                ),
              ),
            ],
          ),
          if (reapertura.notaAdmin != null &&
              reapertura.notaAdmin!.trim().isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              'Nota administrativa: ${reapertura.notaAdmin!}',
              style: GoogleFonts.inter(
                fontSize: 12,
                color: ColoresApp.sobreSuperficie,
                height: 1.4,
              ),
            ),
          ] else if (reapertura.estado == 'pendiente') ...[
            const SizedBox(height: 4),
            Text(
              'Tu solicitud está en revisión por la Alcaldía. No puedes enviar otra mientras esté pendiente.',
              style: GoogleFonts.inter(
                fontSize: 11,
                color: ColoresApp.sobreSuperficieVariante,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

// ── Bottom Sheet: HU7 Calificación ──
class _HojaCalificacion extends StatefulWidget {
  final String idIncidente;
  final String tituloIncidente;
  final VoidCallback alDuplicado;

  const _HojaCalificacion({
    required this.idIncidente,
    required this.tituloIncidente,
    required this.alDuplicado,
  });

  @override
  State<_HojaCalificacion> createState() => _EstadoHojaCalificacion();
}

class _EstadoHojaCalificacion extends State<_HojaCalificacion> {
  final _ctrlComentario = TextEditingController();
  int _estrellas = 0;
  bool _enviando = false;

  static const _etiquetas = [
    'Toca una estrella para calificar',
    'Muy insatisfecho',
    'Insatisfecho',
    'Aceptable',
    'Satisfecho',
    'Muy satisfecho',
  ];

  @override
  void dispose() {
    _ctrlComentario.dispose();
    super.dispose();
  }

  Future<void> _enviar() async {
    if (_estrellas < 1 || _enviando) return;
    setState(() => _enviando = true);
    try {
      final guardada = await ServicioPostResolucion.instancia.calificar(
        idIncidente: widget.idIncidente,
        estrellas: _estrellas,
        comentario: _ctrlComentario.text.trim(),
      );
      if (!mounted) return;
      Navigator.of(context).pop(guardada);
      mostrarAviso(context, 'Gracias por calificar la atención recibida.');
    } on ExcepcionServicio catch (e) {
      if (!mounted) return;
      if (e.duplicado) {
        widget.alDuplicado();
        Navigator.of(context).pop();
      }
      mostrarAviso(context, e.mensaje, error: true);
    } catch (_) {
      if (mounted) {
        mostrarAviso(
          context,
          'No se pudo enviar tu calificación. Intenta de nuevo.',
          error: true,
        );
      }
    } finally {
      if (mounted) setState(() => _enviando = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final inset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, 24 + inset),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: ColoresApp.bordeClaro,
                  borderRadius: BorderRadius.circular(9999),
                ),
              ),
            ),
            const SizedBox(height: 16),
            Text(
              'Calificar atención',
              style: GoogleFonts.montserrat(
                fontSize: 18,
                fontWeight: FontWeight.w700,
                color: ColoresApp.sobreSuperficie,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              widget.tituloIncidente,
              style: GoogleFonts.inter(
                fontSize: 12,
                color: ColoresApp.sobreSuperficieVariante,
              ),
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
            ),
            const SizedBox(height: 18),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: List.generate(5, (idx) {
                final valor = idx + 1;
                final activa = valor <= _estrellas;
                return IconButton(
                  onPressed: _enviando
                      ? null
                      : () => setState(() => _estrellas = valor),
                  iconSize: 38,
                  icon: Icon(
                    activa ? Icons.star : Icons.star_border,
                    color: activa ? ColoresApp.advertencia : ColoresApp.contorno,
                  ),
                );
              }),
            ),
            Center(
              child: Text(
                _etiquetas[_estrellas],
                style: GoogleFonts.inter(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: _estrellas > 0
                      ? ColoresApp.primarioOscuro
                      : ColoresApp.contorno,
                ),
              ),
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _ctrlComentario,
              maxLines: 3,
              maxLength: 300,
              style: GoogleFonts.inter(
                fontSize: 13,
                color: ColoresApp.sobreSuperficie,
              ),
              decoration: InputDecoration(
                labelText: 'Comentario (opcional)',
                hintText: 'Cuéntanos qué te pareció la solución aplicada',
                labelStyle: GoogleFonts.inter(fontSize: 12),
                hintStyle: GoogleFonts.inter(
                  fontSize: 12,
                  color: ColoresApp.contorno,
                ),
                filled: true,
                fillColor: ColoresApp.fondo,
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
                  borderSide:
                      const BorderSide(color: ColoresApp.primario, width: 1.5),
                ),
              ),
            ),
            const SizedBox(height: 14),
            SizedBox(
              width: double.infinity,
              height: 48,
              child: FilledButton(
                style: FilledButton.styleFrom(
                  backgroundColor: ColoresApp.primario,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                onPressed: (_estrellas < 1 || _enviando) ? null : _enviar,
                child: _enviando
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: Colors.white,
                        ),
                      )
                    : Text(
                        'Enviar calificación',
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
    );
  }
}

// ── Bottom Sheet: HU8 Solicitud de reapertura ──
class _HojaReapertura extends StatefulWidget {
  final String idIncidente;
  final String tituloIncidente;
  final VoidCallback alDuplicado;

  const _HojaReapertura({
    required this.idIncidente,
    required this.tituloIncidente,
    required this.alDuplicado,
  });

  @override
  State<_HojaReapertura> createState() => _EstadoHojaReapertura();
}

class _EstadoHojaReapertura extends State<_HojaReapertura> {
  static const _maxFotos = 3;
  final _claveForm = GlobalKey<FormState>();
  final _ctrlJustificacion = TextEditingController();
  final _picker = ImagePicker();
  final List<File> _fotos = [];
  bool _enviando = false;

  @override
  void dispose() {
    _ctrlJustificacion.dispose();
    super.dispose();
  }

  Future<void> _agregarFoto(ImageSource fuente) async {
    if (_fotos.length >= _maxFotos || _enviando) return;
    try {
      final xfile = await _picker.pickImage(
        source: fuente,
        maxWidth: 1600,
        imageQuality: 85,
      );
      if (xfile == null) return;
      final archivo = File(xfile.path);
      if (!ServicioAlmacenamiento.instancia.validarPesoImagen(archivo)) {
        if (mounted) {
          mostrarAviso(
            context,
            'La imagen supera los 5 MB permitidos. Selecciona una más pequeña.',
            error: true,
          );
        }
        return;
      }
      if (mounted) {
        setState(() => _fotos.add(archivo));
      }
    } catch (_) {
      if (mounted) {
        mostrarAviso(
          context,
          'No se pudo acceder a la imagen seleccionada.',
          error: true,
        );
      }
    }
  }

  Future<void> _enviar() async {
    if (!(_claveForm.currentState?.validate() ?? false) || _enviando) return;
    setState(() => _enviando = true);
    try {
      final solicitud =
          await ServicioPostResolucion.instancia.solicitarReapertura(
        idIncidente: widget.idIncidente,
        justificacion: _ctrlJustificacion.text.trim(),
        fotos: List<File>.from(_fotos),
      );
      if (!mounted) return;
      Navigator.of(context).pop(solicitud);
      mostrarAviso(context, 'Solicitud de reapertura enviada correctamente.');
    } on ExcepcionServicio catch (e) {
      if (!mounted) return;
      if (e.duplicado) {
        widget.alDuplicado();
        Navigator.of(context).pop();
      }
      mostrarAviso(context, e.mensaje, error: true);
    } catch (_) {
      if (mounted) {
        mostrarAviso(
          context,
          'No se pudo enviar la solicitud de reapertura.',
          error: true,
        );
      }
    } finally {
      if (mounted) setState(() => _enviando = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final inset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, 24 + inset),
      child: SingleChildScrollView(
        child: Form(
          key: _claveForm,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: ColoresApp.bordeClaro,
                    borderRadius: BorderRadius.circular(9999),
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Text(
                'Solicitar reapertura',
                style: GoogleFonts.montserrat(
                  fontSize: 18,
                  fontWeight: FontWeight.w700,
                  color: ColoresApp.sobreSuperficie,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                widget.tituloIncidente,
                style: GoogleFonts.inter(
                  fontSize: 12,
                  color: ColoresApp.sobreSuperficieVariante,
                ),
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
              ),
              const SizedBox(height: 14),
              TextFormField(
                controller: _ctrlJustificacion,
                maxLines: 4,
                maxLength: 500,
                style: GoogleFonts.inter(
                  fontSize: 13,
                  color: ColoresApp.sobreSuperficie,
                ),
                decoration: InputDecoration(
                  labelText: 'Justificación (obligatoria)',
                  hintText:
                      'Explica por qué el problema persiste o quedó inconcluso (mínimo 15 caracteres).',
                  labelStyle: GoogleFonts.inter(fontSize: 12),
                  hintStyle: GoogleFonts.inter(
                    fontSize: 12,
                    color: ColoresApp.contorno,
                  ),
                  filled: true,
                  fillColor: ColoresApp.fondo,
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
                    borderSide: const BorderSide(
                      color: ColoresApp.primario,
                      width: 1.5,
                    ),
                  ),
                ),
                validator: (v) {
                  final t = v?.trim() ?? '';
                  if (t.length < 15) {
                    return 'Escribe al menos 15 caracteres para justificar la reapertura.';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 12),
              Text(
                'Evidencia fotográfica actual (opcional, máx. $_maxFotos)',
                style: GoogleFonts.inter(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: ColoresApp.sobreSuperficie,
                ),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: (_fotos.length >= _maxFotos || _enviando)
                          ? null
                          : () => _agregarFoto(ImageSource.camera),
                      icon: const Icon(Icons.camera_alt_outlined, size: 16),
                      label: Text(
                        'Cámara',
                        style: GoogleFonts.inter(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: (_fotos.length >= _maxFotos || _enviando)
                          ? null
                          : () => _agregarFoto(ImageSource.gallery),
                      icon: const Icon(Icons.photo_library_outlined, size: 16),
                      label: Text(
                        'Galería',
                        style: GoogleFonts.inter(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
              if (_fotos.isNotEmpty) ...[
                const SizedBox(height: 10),
                SizedBox(
                  height: 76,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: _fotos.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 8),
                    itemBuilder: (_, idx) => Stack(
                      children: [
                        ClipRRect(
                          borderRadius: BorderRadius.circular(10),
                          child: Image.file(
                            _fotos[idx],
                            width: 76,
                            height: 76,
                            fit: BoxFit.cover,
                          ),
                        ),
                        Positioned(
                          top: 4,
                          right: 4,
                          child: GestureDetector(
                            onTap: _enviando
                                ? null
                                : () => setState(() => _fotos.removeAt(idx)),
                            child: Container(
                              width: 22,
                              height: 22,
                              decoration: BoxDecoration(
                                color: Colors.black.withValues(alpha: 0.65),
                                shape: BoxShape.circle,
                              ),
                              child: const Icon(
                                Icons.close,
                                size: 14,
                                color: Colors.white,
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
              const SizedBox(height: 18),
              SizedBox(
                width: double.infinity,
                height: 48,
                child: FilledButton(
                  style: FilledButton.styleFrom(
                    backgroundColor: ColoresApp.primario,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                  onPressed: _enviando ? null : _enviar,
                  child: _enviando
                      ? Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            ),
                            const SizedBox(width: 10),
                            Text(
                              _fotos.isNotEmpty
                                  ? 'Subiendo evidencia...'
                                  : 'Enviando solicitud...',
                              style: GoogleFonts.montserrat(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ],
                        )
                      : Text(
                          'Enviar solicitud',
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
}
