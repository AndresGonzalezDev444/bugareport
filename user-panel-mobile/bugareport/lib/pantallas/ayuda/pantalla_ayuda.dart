import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:bugareport/config/rutas_app.dart';
import 'package:bugareport/config/tema_app.dart';
import 'package:bugareport/widgets/compartidos/estados_pantalla.dart';

/// Centro de ayuda y soporte 100% OFFLINE (HU3).
/// Todo el contenido está embebido en código para garantizar disponibilidad sin internet.
class PantallaAyuda extends StatelessWidget {
  const PantallaAyuda({super.key});

  static const List<_PasoGuia> _pasosReporte = [
    _PasoGuia(
      numero: '1',
      titulo: 'Inicia sesión con tu cuenta ciudadana',
      detalle:
          'Para radicar reportes y hacerles seguimiento necesitas una cuenta activa. Si solo deseas consultar el mapa, puedes explorar como invitado.',
    ),
    _PasoGuia(
      numero: '2',
      titulo: 'Toca el botón "Reportar" y toma la foto',
      detalle:
          'Usa la cámara o selecciona una foto reciente de tu galería donde el problema se vea con claridad. La fotografía es obligatoria como evidencia.',
    ),
    _PasoGuia(
      numero: '3',
      titulo: 'Verifica la ubicación GPS del incidente',
      detalle:
          'BugaReport captura tus coordenadas automáticamente. Espera unos segundos hasta que la ubicación se fije en el mapa antes de enviar.',
    ),
    _PasoGuia(
      numero: '4',
      titulo: 'Describe el problema y elige la categoría',
      detalle:
          'Selecciona si se trata de Hueco / Vía, Servicios Públicos, Comunitario o Aseo y Parques; indica la severidad y escribe un título claro.',
    ),
    _PasoGuia(
      numero: '5',
      titulo: 'Envía el reporte o guárdalo como borrador',
      detalle:
          'Si tienes conexión, el reporte llega al instante a la Alcaldía. Si estás sin internet, se guarda como borrador local para enviarlo luego.',
    ),
  ];

  static const List<_EstadoExplicacion> _estados = [
    _EstadoExplicacion(
      nombre: 'Pendiente',
      clave: 'pendiente',
      descripcion:
          'Tu reporte fue radicado correctamente y está en cola para revisión y asignación de cuadrilla por parte de la Alcaldía.',
      colorTexto: Color(0xFF131A36),
      colorFondo: Color(0xFFECEDFF),
      colorPunto: ColoresApp.primario,
    ),
    _EstadoExplicacion(
      nombre: 'En Proceso',
      clave: 'en_proceso',
      descripcion:
          'La dependencia correspondiente ya asignó el caso y el equipo operativo está gestionando o interviniendo el incidente.',
      colorTexto: Color(0xFF6A3B03),
      colorFondo: Color(0xFFFDDCC0),
      colorPunto: ColoresApp.secundario,
    ),
    _EstadoExplicacion(
      nombre: 'Resuelto',
      clave: 'resuelto',
      descripcion:
          'La intervención finalizó y el reporte fue cerrado. Desde "Mis Reportes" podrás calificar la atención o solicitar reapertura si el daño persiste.',
      colorTexto: Color(0xFF003223),
      colorFondo: Color(0xFFBBEED6),
      colorPunto: ColoresApp.terciario,
    ),
  ];

  static const List<_CategoriaFaq> _categoriasFaq = [
    _CategoriaFaq(
      titulo: 'Cuenta y acceso',
      icono: Icons.person_outline,
      preguntas: [
        _PreguntaFaq(
          pregunta: '¿Necesito cuenta para usar BugaReport?',
          respuesta:
              'Puedes explorar el mapa de incidentes, comunicados oficiales, intervenciones urbanas y este centro de ayuda en modo invitado. Para crear reportes, calificar atenciones, pedir reaperturas o radicar peticiones debes iniciar sesión.',
        ),
        _PreguntaFaq(
          pregunta: '¿Qué hago si olvidé mi contraseña?',
          respuesta:
              'En la pantalla de inicio de sesión toca "¿Olvidaste tu contraseña?", escribe el correo registrado y sigue el enlace de recuperación que llegará a tu bandeja de entrada.',
        ),
      ],
    ),
    _CategoriaFaq(
      titulo: 'Reportes y borradores sin conexión',
      icono: Icons.assignment_outlined,
      preguntas: [
        _PreguntaFaq(
          pregunta: '¿Qué pasa si intento reportar sin internet?',
          respuesta:
              'La app guarda automáticamente los datos, la foto y las coordenadas como un borrador en tu teléfono. Cuando recuperes conexión, abre "Reportar" o "Borradores" para recuperarlo y enviarlo.',
        ),
        _PreguntaFaq(
          pregunta: '¿Por qué la app rechazó una foto de mi galería?',
          respuesta:
              'Para garantizar reportes actualizados, las fotos deben ser recientes y no superar los 5 MB. Si tu foto es antigua o muy pesada, toma una fotografía nueva directamente desde la cámara.',
        ),
      ],
    ),
    _CategoriaFaq(
      titulo: 'Seguimiento, calificación y reapertura',
      icono: Icons.track_changes_outlined,
      preguntas: [
        _PreguntaFaq(
          pregunta: '¿Cómo sé en qué estado va mi reporte?',
          respuesta:
              'Ingresa a "Mis Reportes" desde la pantalla de inicio. Cada tarjeta muestra el estado actual (Pendiente, En Proceso o Resuelto) y una barra de progreso de 4 fases: Radicado, Asignado, En Cuadrilla y Resuelto.',
        ),
        _PreguntaFaq(
          pregunta: '¿Qué hago si marcaron mi reporte como resuelto pero el daño sigue?',
          respuesta:
              'Abre "Mis Reportes", ubica el incidente resuelto y toca "Solicitar reapertura". Describe por qué el problema persiste (mínimo 15 caracteres) y adjunta fotos actuales como evidencia para que el equipo revise el caso.',
        ),
        _PreguntaFaq(
          pregunta: '¿Puedo calificar más de una vez el mismo reporte?',
          respuesta:
              'No. Cada reporte resuelto admite una única calificación de 1 a 5 estrellas con comentario opcional para mantener estadísticas transparentes de satisfacción.',
        ),
      ],
    ),
    _CategoriaFaq(
      titulo: 'Privacidad y protección de datos',
      icono: Icons.shield_outlined,
      preguntas: [
        _PreguntaFaq(
          pregunta: '¿Mis datos personales son públicos en el mapa?',
          respuesta:
              'No. En el mapa ciudadano solo se muestran la ubicación del incidente, su categoría, severidad, descripción y fotografía. Tu nombre, correo, documento y celular están protegidos conforme a la Ley 1581 de Habeas Data.',
        ),
      ],
    ),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ColoresApp.fondo,
      appBar: appBarBuga(context, 'Ayuda y soporte'),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
        children: [
          _construirBannerOffline(),
          const SizedBox(height: 20),

          _tituloSeccion('Guía paso a paso para reportar', Icons.format_list_numbered),
          const SizedBox(height: 10),
          _construirGuiaPasos(),
          const SizedBox(height: 24),

          _tituloSeccion('Estados del reporte y seguimiento', Icons.timeline),
          const SizedBox(height: 10),
          _construirSeccionEstados(),
          const SizedBox(height: 24),

          _tituloSeccion('Recomendaciones para fotos y GPS', Icons.tips_and_updates_outlined),
          const SizedBox(height: 10),
          _construirRecomendaciones(),
          const SizedBox(height: 24),

          _tituloSeccion('Preguntas frecuentes', Icons.help_outline),
          const SizedBox(height: 10),
          ..._categoriasFaq.map(
            (cat) => Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: _TarjetaCategoriaFaq(categoria: cat),
            ),
          ),

          const SizedBox(height: 12),
          _construirCtaSolicitudes(context),
        ],
      ),
    );
  }

  Widget _construirBannerOffline() {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: ColoresApp.superficie,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: ColoresApp.terciarioClaro),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.05),
            blurRadius: 6,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: ColoresApp.terciarioClaro.withValues(alpha: 0.6),
              borderRadius: BorderRadius.circular(12),
            ),
            child: const Icon(
              Icons.offline_pin_outlined,
              color: ColoresApp.terciarioOscuro,
              size: 24,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Centro de ayuda sin conexión',
                  style: GoogleFonts.montserrat(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                    color: ColoresApp.sobreSuperficie,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  'Toda esta guía está disponible directamente en tu dispositivo, incluso sin datos móviles ni Wi-Fi.',
                  style: GoogleFonts.inter(
                    fontSize: 12,
                    color: ColoresApp.sobreSuperficieVariante,
                    height: 1.45,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _tituloSeccion(String texto, IconData icono) {
    return Row(
      children: [
        Icon(icono, size: 18, color: ColoresApp.primarioOscuro),
        const SizedBox(width: 8),
        Expanded(
          child: Text(
            texto,
            style: GoogleFonts.montserrat(
              fontSize: 15,
              fontWeight: FontWeight.w700,
              color: ColoresApp.primarioOscuro,
            ),
          ),
        ),
      ],
    );
  }

  Widget _construirGuiaPasos() {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: decoracionTarjeta(),
      child: Column(
        children: _pasosReporte.asMap().entries.map((entry) {
          final idx = entry.key;
          final paso = entry.value;
          final esUltimo = idx == _pasosReporte.length - 1;
          return Padding(
            padding: EdgeInsets.only(bottom: esUltimo ? 0 : 14),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 28,
                  height: 28,
                  alignment: Alignment.center,
                  decoration: const BoxDecoration(
                    color: ColoresApp.primario,
                    shape: BoxShape.circle,
                  ),
                  child: Text(
                    paso.numero,
                    style: GoogleFonts.montserrat(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: Colors.white,
                    ),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        paso.titulo,
                        style: GoogleFonts.inter(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: ColoresApp.sobreSuperficie,
                        ),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        paso.detalle,
                        style: GoogleFonts.inter(
                          fontSize: 12,
                          color: ColoresApp.sobreSuperficieVariante,
                          height: 1.45,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          );
        }).toList(),
      ),
    );
  }

  Widget _construirSeccionEstados() {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: decoracionTarjeta(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Cada reporte avanza por un flujo transparente que puedes consultar en "Mis Reportes":',
            style: GoogleFonts.inter(
              fontSize: 12,
              color: ColoresApp.sobreSuperficieVariante,
              height: 1.45,
            ),
          ),
          const SizedBox(height: 14),
          ..._estados.asMap().entries.map((entry) {
            final e = entry.value;
            final esUltimo = entry.key == _estados.length - 1;
            return Padding(
              padding: EdgeInsets.only(bottom: esUltimo ? 0 : 12),
              child: Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: ColoresApp.fondo,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: ColoresApp.bordeClaro),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 4,
                          ),
                          decoration: BoxDecoration(
                            color: e.colorFondo,
                            borderRadius: BorderRadius.circular(9999),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Container(
                                width: 7,
                                height: 7,
                                decoration: BoxDecoration(
                                  color: e.colorPunto,
                                  shape: BoxShape.circle,
                                ),
                              ),
                              const SizedBox(width: 6),
                              Text(
                                e.nombre,
                                style: GoogleFonts.inter(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w700,
                                  color: e.colorTexto,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 8),
                        Text(
                          '(${e.clave})',
                          style: GoogleFonts.inter(
                            fontSize: 11,
                            color: ColoresApp.contorno,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text(
                      e.descripcion,
                      style: GoogleFonts.inter(
                        fontSize: 12,
                        color: ColoresApp.sobreSuperficieVariante,
                        height: 1.45,
                      ),
                    ),
                  ],
                ),
              ),
            );
          }),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: const Color(0xFFF3F2FF),
              borderRadius: BorderRadius.circular(12),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(
                  Icons.notifications_active_outlined,
                  size: 18,
                  color: ColoresApp.primarioOscuro,
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Seguimiento en 4 fases: Radicado, Asignado, En Cuadrilla y Resuelto. Activa las notificaciones en Configuración para enterarte de cada cambio.',
                    style: GoogleFonts.inter(
                      fontSize: 12,
                      color: ColoresApp.sobreSuperficie,
                      height: 1.4,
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

  Widget _construirRecomendaciones() {
    return Column(
      children: [
        _TarjetaConsejos(
          icono: Icons.camera_alt_outlined,
          colorIcono: ColoresApp.primario,
          fondoIcono: ColoresApp.primarioClaro,
          titulo: 'Fotografías claras y útiles',
          consejos: const [
            'Toma la foto con buena luz natural y evita el contraluz directo.',
            'Encuadra el daño completo junto con una referencia del entorno (andén, esquina o poste).',
            'Mantén el teléfono firme para evitar imágenes borrosas antes de confirmar.',
            'Evita incluir rostros de personas o placas de vehículos si no son necesarios.',
            'Usa una fotografía reciente y menor a 5 MB para evitar demoras en la carga.',
          ],
        ),
        const SizedBox(height: 12),
        _TarjetaConsejos(
          icono: Icons.gps_fixed,
          colorIcono: ColoresApp.terciario,
          fondoIcono: ColoresApp.terciarioClaro,
          titulo: 'Habilitar ubicación GPS con precisión',
          consejos: const [
            'Activa el servicio de Ubicación (GPS) en los ajustes rápidos de tu teléfono.',
            'Concede el permiso de ubicación "Mientras se usa la app" cuando BugaReport lo solicite.',
            'Toma la ubicación al aire libre o cerca del incidente; bajo techo la señal puede desviarse.',
            'Verifica que las coordenadas aparezcan cargadas antes de presionar "Enviar reporte".',
          ],
        ),
      ],
    );
  }

  Widget _construirCtaSolicitudes(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: decoracionTarjeta(
        borde: ColoresApp.primario.withValues(alpha: 0.25),
      ),
      child: Row(
        children: [
          Container(
            width: 42,
            height: 42,
            decoration: BoxDecoration(
              color: ColoresApp.primarioClaro,
              borderRadius: BorderRadius.circular(12),
            ),
            child: const Icon(
              Icons.support_agent_outlined,
              color: ColoresApp.primarioOscuro,
              size: 22,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '¿Necesitas atención adicional?',
                  style: GoogleFonts.montserrat(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: ColoresApp.sobreSuperficie,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  'Radica una petición, queja, reclamo o sugerencia.',
                  style: GoogleFonts.inter(
                    fontSize: 12,
                    color: ColoresApp.sobreSuperficieVariante,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: ColoresApp.primario,
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(10),
              ),
            ),
            onPressed: () =>
                Navigator.of(context).pushNamed(RutasApp.solicitudes),
            child: Text(
              'Ir',
              style: GoogleFonts.inter(
                fontSize: 12,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _TarjetaConsejos extends StatelessWidget {
  final IconData icono;
  final Color colorIcono;
  final Color fondoIcono;
  final String titulo;
  final List<String> consejos;

  const _TarjetaConsejos({
    required this.icono,
    required this.colorIcono,
    required this.fondoIcono,
    required this.titulo,
    required this.consejos,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: decoracionTarjeta(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(
                  color: fondoIcono.withValues(alpha: 0.65),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(icono, size: 19, color: colorIcono),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  titulo,
                  style: GoogleFonts.montserrat(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: ColoresApp.sobreSuperficie,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          ...consejos.map(
            (c) => Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding: const EdgeInsets.only(top: 3),
                    child: Icon(
                      Icons.check_circle_outline,
                      size: 15,
                      color: colorIcono,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      c,
                      style: GoogleFonts.inter(
                        fontSize: 12,
                        color: ColoresApp.sobreSuperficieVariante,
                        height: 1.45,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _TarjetaCategoriaFaq extends StatelessWidget {
  final _CategoriaFaq categoria;
  const _TarjetaCategoriaFaq({required this.categoria});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: decoracionTarjeta(),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 6),
            child: Row(
              children: [
                Icon(categoria.icono, size: 17, color: ColoresApp.primario),
                const SizedBox(width: 8),
                Text(
                  categoria.titulo,
                  style: GoogleFonts.montserrat(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: ColoresApp.primarioOscuro,
                  ),
                ),
              ],
            ),
          ),
          Theme(
            data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
            child: Column(
              children: categoria.preguntas.map((p) {
                return ExpansionTile(
                  tilePadding: const EdgeInsets.symmetric(horizontal: 16),
                  childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
                  iconColor: ColoresApp.primario,
                  collapsedIconColor: ColoresApp.contorno,
                  title: Text(
                    p.pregunta,
                    style: GoogleFonts.inter(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: ColoresApp.sobreSuperficie,
                    ),
                  ),
                  children: [
                    Align(
                      alignment: Alignment.centerLeft,
                      child: Text(
                        p.respuesta,
                        style: GoogleFonts.inter(
                          fontSize: 12,
                          color: ColoresApp.sobreSuperficieVariante,
                          height: 1.5,
                        ),
                      ),
                    ),
                  ],
                );
              }).toList(),
            ),
          ),
        ],
      ),
    );
  }
}

class _PasoGuia {
  final String numero;
  final String titulo;
  final String detalle;
  const _PasoGuia({
    required this.numero,
    required this.titulo,
    required this.detalle,
  });
}

class _EstadoExplicacion {
  final String nombre;
  final String clave;
  final String descripcion;
  final Color colorTexto;
  final Color colorFondo;
  final Color colorPunto;

  const _EstadoExplicacion({
    required this.nombre,
    required this.clave,
    required this.descripcion,
    required this.colorTexto,
    required this.colorFondo,
    required this.colorPunto,
  });
}

class _CategoriaFaq {
  final String titulo;
  final IconData icono;
  final List<_PreguntaFaq> preguntas;

  const _CategoriaFaq({
    required this.titulo,
    required this.icono,
    required this.preguntas,
  });
}

class _PreguntaFaq {
  final String pregunta;
  final String respuesta;

  const _PreguntaFaq({required this.pregunta, required this.respuesta});
}
