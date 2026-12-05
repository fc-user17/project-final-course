
package com.pe.recursos_humanos.boletas;

import com.pe.recursos_humanos.trabajadores.PersonalService;
import com.pe.recursos_humanos.trabajadores.Trabajador;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import com.pe.recursos_humanos.trabajadores.Trabajador;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.LocalDateTime;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.UUID;

@Service
public class BoletaPagoService {

    private static final long TAMANO_MAXIMO = 10 * 1024 * 1024;

    private final BoletaPagoRepository boletaRepository;
    private final PersonalService personalService;
    private final Path carpetaBoletas;

    public BoletaPagoService(
            BoletaPagoRepository boletaRepository,
            PersonalService personalService,
            @Value("${boletas.directorio:uploads/boletas}")
            String directorioBoletas) {

        this.boletaRepository = boletaRepository;
        this.personalService = personalService;

        this.carpetaBoletas = Paths.get(directorioBoletas)
                .toAbsolutePath()
                .normalize();
    }

    // Registrar una boleta de pago.
    @Transactional
    public BoletaPago registrar(
            Long trabajadorId,
            Integer mes,
            Integer anio,
            MultipartFile archivo) {

        if (trabajadorId == null) {
            throw new IllegalArgumentException(
                    "Debes seleccionar un trabajador");
        }

        if (mes == null || mes < 1 || mes > 12) {
            throw new IllegalArgumentException(
                    "El mes debe estar entre 1 y 12");
        }

        if (anio == null || anio < 2000 || anio > 2100) {
            throw new IllegalArgumentException(
                    "El año ingresado no es válido");
        }

        Trabajador trabajador = personalService
                .buscarPorId(trabajadorId)
                .orElseThrow(() -> new NoSuchElementException(
                        "No existe el trabajador seleccionado"));

        if (archivo == null || archivo.isEmpty()) {
            throw new IllegalArgumentException(
                    "Debes seleccionar un archivo PDF");
        }

        if (archivo.getSize() > TAMANO_MAXIMO) {
            throw new IllegalArgumentException(
                    "La boleta no puede superar los 10 MB");
        }

        String nombreOriginal = archivo.getOriginalFilename();

        if (nombreOriginal == null || nombreOriginal.isBlank()
                || !nombreOriginal.toLowerCase().endsWith(".pdf")) {
            throw new IllegalArgumentException(
                    "El archivo debe tener extensión PDF");
        }

        if (boletaRepository
                .existsByTrabajadorIdAndPeriodoMesAndPeriodoAnio(
                        trabajadorId, mes, anio)) {

            throw new IllegalStateException(
                    "Ya existe una boleta para este trabajador y periodo");
        }

        // Validar que el contenido realmente sea PDF.
        try (InputStream entrada = archivo.getInputStream()) {

            byte[] encabezado = entrada.readNBytes(5);

            if (encabezado.length != 5
                    || encabezado[0] != '%'
                    || encabezado[1] != 'P'
                    || encabezado[2] != 'D'
                    || encabezado[3] != 'F'
                    || encabezado[4] != '-') {

                throw new IllegalArgumentException(
                        "El archivo seleccionado no es un PDF válido");
            }

        } catch (IOException e) {
            throw new IllegalStateException(
                    "No se pudo validar el archivo PDF", e);
        }

        String nombreSeguro = Paths.get(nombreOriginal)
                .getFileName()
                .toString();

        String nombreGuardado = UUID.randomUUID() + ".pdf";

        Path destino = carpetaBoletas
                .resolve(nombreGuardado)
                .normalize();

        if (!destino.startsWith(carpetaBoletas)) {
            throw new IllegalArgumentException(
                    "La ruta del archivo no es válida");
        }

        try {
            Files.createDirectories(carpetaBoletas);

            Files.copy(
                    archivo.getInputStream(),
                    destino,
                    StandardCopyOption.REPLACE_EXISTING
            );

            BoletaPago boleta = new BoletaPago();

            boleta.setTrabajadorId(trabajador.getId());
            boleta.setPeriodoMes(mes);
            boleta.setPeriodoAnio(anio);
            boleta.setNombreArchivo(nombreSeguro);
            boleta.setRutaArchivo(destino.toString());
            boleta.setFechaCarga(LocalDateTime.now());

            return boletaRepository.save(boleta);

        } catch (IOException | RuntimeException e) {

            try {
                Files.deleteIfExists(destino);
            } catch (IOException error) {
                e.addSuppressed(error);
            }

            throw new IllegalStateException(
                    "No se pudo guardar la boleta de pago", e);
        }
    }

    // Listar todas las boletas.
    public List<BoletaPago> listarTodas() {
        return boletaRepository.findAll();
    }

    // Consultar historial de un trabajador.
    public List<BoletaPago> listarPorTrabajador(Long trabajadorId) {

        if (!personalService.buscarPorId(trabajadorId).isPresent()) {
            throw new NoSuchElementException(
                    "No existe el trabajador");
        }

        return boletaRepository
                .findByTrabajadorIdOrderByPeriodoAnioDescPeriodoMesDesc(
                        trabajadorId);
    }

    // Consultar boletas por trabajador y año.
    public List<BoletaPago> listarPorAnio(
            Long trabajadorId,
            Integer anio) {

        return boletaRepository
                .findByTrabajadorIdAndPeriodoAnioOrderByPeriodoMesDesc(
                        trabajadorId, anio);
    }

    // Obtener la ubicación privada del PDF.
    public Path obtenerRutaArchivo(Long boletaId) {

        BoletaPago boleta = boletaRepository.findById(boletaId)
                .orElseThrow(() -> new NoSuchElementException(
                        "No existe la boleta solicitada"));

        Path ruta = Paths.get(boleta.getRutaArchivo())
                .toAbsolutePath()
                .normalize();

        if (!ruta.startsWith(carpetaBoletas)
                || !Files.isRegularFile(ruta)) {

            throw new NoSuchElementException(
                    "No se encuentra el archivo de la boleta");
        }

        return ruta;
    }
}
