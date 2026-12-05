
package com.pe.recursos_humanos.boletas;

import com.pe.recursos_humanos.trabajadores.Trabajador;
import com.pe.recursos_humanos.trabajadores.TrabajadorRepository;
import com.pe.security.UserDetailsImpl;

import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.file.Path;
import java.util.List;
import java.util.NoSuchElementException;

@RestController
@RequestMapping("/api/boletas")
@CrossOrigin(origins = {
        "http://127.0.0.1:5500",
        "http://localhost:5500"
})
public class BoletaPagoController {

    private final BoletaPagoService boletaService;
    private final BoletaPagoRepository boletaRepository;
    private final TrabajadorRepository trabajadorRepository;

    public BoletaPagoController(
            BoletaPagoService boletaService,
            BoletaPagoRepository boletaRepository,
            TrabajadorRepository trabajadorRepository) {

        this.boletaService = boletaService;
        this.boletaRepository = boletaRepository;
        this.trabajadorRepository = trabajadorRepository;
    }

    // ==========================================
    // RR. HH.: REGISTRAR BOLETA
    // ==========================================

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
   @PreAuthorize("hasAnyRole('ADMIN', 'RRHH')")
    public ResponseEntity<?> registrar(
            @RequestParam Long trabajadorId,
            @RequestParam Integer mes,
            @RequestParam Integer anio,
            @RequestParam MultipartFile archivo) {

        try {
            BoletaPago boleta = boletaService.registrar(
                    trabajadorId,
                    mes,
                    anio,
                    archivo
            );

            return ResponseEntity.status(201).body(boleta);

        } catch (NoSuchElementException e) {
            return ResponseEntity.status(404).body(e.getMessage());

        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());

        } catch (IllegalStateException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    // ==========================================
    // RR. HH.: LISTAR TODAS LAS BOLETAS
    // ==========================================

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'RRHH')")
    public ResponseEntity<List<BoletaPago>> listarTodas() {

        return ResponseEntity.ok(
                boletaService.listarTodas()
        );
    }

    // ==========================================
    // TRABAJADOR: CONSULTAR SUS PROPIAS BOLETAS
    // ==========================================

    @GetMapping("/mis-boletas")
    @PreAuthorize("hasRole('TRABAJADOR')")
    public ResponseEntity<?> misBoletas(
            @AuthenticationPrincipal UserDetailsImpl usuario) {

        if (usuario == null) {
            return ResponseEntity.status(401).body(
                    "No se pudo identificar al usuario");
        }

        return trabajadorRepository
                .findByUsuario_Id(usuario.getId())
                .<ResponseEntity<?>>map(trabajador ->
                        ResponseEntity.ok(
                                boletaService.listarPorTrabajador(
                                        trabajador.getId()
                                )
                        )
                )
                .orElseGet(() ->
                        ResponseEntity.status(404).body(
                                "No existe un trabajador vinculado a esta cuenta"
                        )
                );
    }

    // ==========================================
    // DESCARGAR O VISUALIZAR UNA BOLETA
    // ==========================================

    @GetMapping("/{id}/archivo")
    public ResponseEntity<?> descargarArchivo(
            @PathVariable Long id,
            @AuthenticationPrincipal UserDetailsImpl usuario) {

        try {

            BoletaPago boleta = boletaRepository.findById(id)
                    .orElseThrow(() ->
                            new NoSuchElementException(
                                    "No existe la boleta solicitada"
                            )
                    );

            // Verificar que sea RRHH, ADMIN o el trabajador propietario.
            boolean autorizado = usuario != null &&
                    usuario.getAuthorities().stream().anyMatch(rol ->
                            rol.getAuthority().equals("ROLE_ADMIN")
                                    || rol.getAuthority().equals("ROLE_RRHH")
                    );

            if (!autorizado && usuario != null) {

                Trabajador trabajador = trabajadorRepository
                        .findByUsuario_Id(usuario.getId())
                        .orElse(null);

                autorizado = trabajador != null
                        && trabajador.getId().equals(
                                boleta.getTrabajadorId()
                        );
            }

            if (!autorizado) {
                return ResponseEntity.status(403).body(
                        "No tienes permiso para consultar esta boleta"
                );
            }

            Path ruta = boletaService.obtenerRutaArchivo(id);

            Resource recurso = new UrlResource(ruta.toUri());

            if (!recurso.exists() || !recurso.isReadable()) {
                return ResponseEntity.notFound().build();
            }

            return ResponseEntity.ok()
                    .contentType(MediaType.APPLICATION_PDF)
                    .header(
                            HttpHeaders.CONTENT_DISPOSITION,
                            "inline; filename=\"boleta.pdf\""
                    )
                    .body(recurso);

        } catch (NoSuchElementException e) {

            return ResponseEntity.notFound().build();

        } catch (Exception e) {

            return ResponseEntity.internalServerError().body(
                    "No se pudo abrir la boleta de pago"
            );
        }
    }
}
