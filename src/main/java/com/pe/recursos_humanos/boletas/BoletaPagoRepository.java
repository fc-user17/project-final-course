
package com.pe.recursos_humanos.boletas;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface BoletaPagoRepository
        extends JpaRepository<BoletaPago, Long> {

    // Consultar todas las boletas de un trabajador.
    List<BoletaPago> findByTrabajadorIdOrderByPeriodoAnioDescPeriodoMesDesc(
            Long trabajadorId
    );

    // Consultar boletas de un trabajador por año.
    List<BoletaPago> findByTrabajadorIdAndPeriodoAnioOrderByPeriodoMesDesc(
            Long trabajadorId,
            Integer periodoAnio
    );

    // Buscar una boleta por trabajador y periodo.
    Optional<BoletaPago> findByTrabajadorIdAndPeriodoMesAndPeriodoAnio(
            Long trabajadorId,
            Integer periodoMes,
            Integer periodoAnio
    );

    // Comprobar si ya existe una boleta para ese periodo.
    boolean existsByTrabajadorIdAndPeriodoMesAndPeriodoAnio(
            Long trabajadorId,
            Integer periodoMes,
            Integer periodoAnio
    );
}
