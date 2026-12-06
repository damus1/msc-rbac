using Msc.Rbac.Domain.Permisos;

namespace Msc.Rbac.Domain.Tests;

public class MotorPermisosTests
{
    private static readonly DateOnly Hoy = new(2026, 12, 6);
    private static readonly PermisoLegado Operador = new(20, 3);
    private static readonly PermisoLegado Facturador = new(30, 4);
    private static readonly PermisoLegado Consulta = new(10, 2);

    [Fact]
    public void Suma_los_permisos_de_todos_sus_perfiles_sin_duplicar()
    {
        var asignaciones = new[]
        {
            new AsignacionVigente(1, 1, [Operador, Facturador]),
            new AsignacionVigente(2, 1, [Operador]),
        };

        var permisos = MotorPermisos.Calcular(true, asignaciones, [], Hoy);

        Assert.Equal(2, permisos.Count);
        Assert.All(permisos, p => Assert.Equal(OrigenPermiso.Perfil, p.Origen));
    }

    [Fact]
    public void Una_concesion_vigente_agrega_un_permiso_con_origen_excepcion()
    {
        var permisos = MotorPermisos.Calcular(
            true,
            [new AsignacionVigente(1, 1, [Operador])],
            [new ExcepcionVigente(Consulta, TipoExcepcion.Concesion, Hoy.AddDays(30))],
            Hoy);

        Assert.Contains(new PermisoEfectivo(Consulta, OrigenPermiso.Excepcion), permisos);
    }

    [Fact]
    public void Un_retiro_vigente_quita_un_permiso_que_da_el_perfil()
    {
        var permisos = MotorPermisos.Calcular(
            true,
            [new AsignacionVigente(1, 1, [Operador, Facturador])],
            [new ExcepcionVigente(Facturador, TipoExcepcion.Retiro, Hoy.AddDays(10))],
            Hoy);

        Assert.DoesNotContain(permisos, p => p.Permiso == Facturador);
    }

    [Fact]
    public void Una_excepcion_vencida_no_tiene_efecto() // CP-13
    {
        var permisos = MotorPermisos.Calcular(
            true,
            [new AsignacionVigente(1, 1, [Operador])],
            [new ExcepcionVigente(Consulta, TipoExcepcion.Concesion, Hoy.AddDays(-1))],
            Hoy);

        Assert.DoesNotContain(permisos, p => p.Permiso == Consulta);
    }

    [Fact]
    public void Un_colaborador_desactivado_no_tiene_ningun_permiso() // CP-06
    {
        var permisos = MotorPermisos.Calcular(
            false,
            [new AsignacionVigente(1, 1, [Operador])],
            [new ExcepcionVigente(Consulta, TipoExcepcion.Concesion, Hoy.AddDays(30))],
            Hoy);

        Assert.Empty(permisos);
    }

    [Fact]
    public void Si_el_perfil_ya_da_el_permiso_el_origen_sigue_siendo_perfil()
    {
        var permisos = MotorPermisos.Calcular(
            true,
            [new AsignacionVigente(1, 1, [Operador])],
            [new ExcepcionVigente(Operador, TipoExcepcion.Concesion, Hoy.AddDays(30))],
            Hoy);

        Assert.Equal(OrigenPermiso.Perfil, Assert.Single(permisos).Origen);
    }
}
