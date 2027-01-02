package io.github.fabiangrunau92.zeppbridge;

import static org.junit.Assert.*;

import io.github.fabiangrunau92.zeppbridge.Rules.*;
import java.util.List;
import org.junit.Test;

public class RulesTest {
    @Test
    public void vergleichErstAbDreiTagen() {
        assertEquals(Check.WAIT, Rules.check(Metric.HRV, List.of(new double[] { 40, 40 }, new double[] { 41, 41 })));
        assertEquals(Check.OK, Rules.check(Metric.HRV, List.of(new double[] { 40, 41 }, new double[] { 41, 41 }, new double[] { 38, 36 })));
        assertEquals(Check.DIFF, Rules.check(Metric.HRV, List.of(new double[] { 40, 50 }, new double[] { 41, 41 }, new double[] { 38, 49 })));
    }

    @Test
    public void ueberschreibtNichtsFremdes() {
        assertTrue(Rules.write(Metric.RHR, Check.OK, 52.0, null, null));
        assertFalse(Rules.write(Metric.RHR, Check.OK, 52.0, 55.0, null));
        assertFalse(Rules.write(Metric.RHR, Check.OK, 52.0, 55.0, 53.0));
        assertTrue(Rules.write(Metric.RHR, Check.OK, 52.0, 55.0, 55.0));
        assertFalse(Rules.write(Metric.RHR, Check.OK, 55.0, 55.0, 55.0));
        assertFalse(Rules.write(Metric.RHR, Check.WAIT, 52.0, null, null));
        assertFalse(Rules.write(Metric.RHR, Check.DIFF, 52.0, null, null));
        assertFalse("Nickerchen ist keine Nacht", Rules.write(Metric.SLEEP, Check.OK, 3600.0, null, null));
    }

    @Test
    public void taktNachTageszeit() {
        assertEquals(15, Rules.every(6, 4, 11, 15, 60, 0));
        assertEquals(60, Rules.every(11, 4, 11, 15, 60, 0));
        assertEquals(0, Rules.every(22, 4, 11, 15, 60, 0));
        assertEquals(0, Rules.every(3, 4, 11, 15, 60, 0));
        assertTrue(Rules.due(15, 15 * 60000L));
        assertFalse(Rules.due(60, 15 * 60000L));
        assertTrue("Android darf etwas früher kommen", Rules.due(60, 50 * 60000L));
        assertFalse("Pause", Rules.due(0, 999 * 60000L));
        assertTrue("Uhr zurückgestellt", Rules.due(60, -5));
    }

    @Test
    public void akkuAusLaeufenUndDauer() {
        // 7 h alle 15 min und 11 h stündlich
        assertEquals(39, Rules.runsPerDay(4, 11, 15, 60, 0), 1e-9);
        // 39 Läufe zu 4 s, je 6 s Funk danach, 250 mA
        assertEquals(27.08, Rules.mah(39, 4), 0.01);
    }

    @Test
    public void nachEinerPauseWeiterZurueck() {
        long d = 86400000L;
        assertEquals(3, Rules.span(d / 2, 3, 30));
        assertEquals(8, Rules.span(5 * d + 1, 3, 30));
        assertEquals(30, Rules.span(999 * d, 3, 30));
        assertEquals(3, Rules.span(-d, 3, 30));
    }

    @Test
    public void mitdenken() {
        assertEquals("Nacht da: morgens ruhig", 60, Rules.adapt(15, 15, 60, true, false));
        assertEquals("noch nichts da", 15, Rules.adapt(15, 15, 60, false, false));
        assertEquals("mittags fehlt die HRV", 15, Rules.adapt(60, 15, 60, false, true));
        assertEquals("Pause bleibt Pause", 0, Rules.adapt(0, 15, 60, false, true));
        assertEquals("tagsüber Pause gewählt", 60, Rules.adapt(15, 15, 0, true, false));
        assertEquals("tagsüber schneller als morgens", 30, Rules.adapt(30, 30, 15, true, false));
    }

    @Test
    public void genauEineQuelle() {
        java.util.Map<String, Integer> d = new java.util.TreeMap<>(java.util.Map.of("uhr", 3, "waage", 9));
        assertEquals("uhr", Rules.pick("", "uhr", d));
        assertEquals("waage", Rules.pick("", null, d));
        assertEquals("waage", Rules.pick("waage", "uhr", d));
        assertNull("gewählte App liefert nicht: kein stiller Wechsel", Rules.pick("weg", "uhr", d));
        assertNull(Rules.pick("", "uhr", java.util.Map.of()));
    }

    @Test
    public void zusatzwerteBrauchenKeinenVergleichAberKeinenWiderspruch() {
        assertTrue(Rules.write(Metric.WEIGHT, Check.WAIT, 71.3, null, null));
        assertFalse(Rules.write(Metric.WEIGHT, Check.WAIT, 71.3, 72.0, null));
        assertFalse(Rules.write(Metric.WEIGHT, Check.DIFF, 71.3, null, null));
        assertFalse("unsinnig", Rules.write(Metric.WEIGHT, Check.OK, 3.0, null, null));
        assertTrue(Rules.write(Metric.WEIGHT, Check.OK, 71.3, 71.2, 71.2));
        assertFalse(Rules.write(Metric.WEIGHT, Check.OK, 71.3, 71.3, 71.3));
        assertEquals(71.3, Metric.WEIGHT.round(71.34), 1e-9);
    }

    @Test
    public void nachtErstFertigWennDanachPulsKam() {
        long m = 60000L;
        assertFalse("Abgleich mitten in der Nacht", Rules.over(300 * m, 300 * m, 330 * m));
        assertTrue(Rules.over(300 * m, 316 * m, 320 * m));
        assertFalse("kein Puls", Rules.over(300 * m, 0, 330 * m));
        assertTrue(Rules.over(300 * m, 0, 390 * m));
    }

    @Test
    public void schritteFormatWieFitnessHub() {
        Integer[] h = new Integer[24];
        h[8] = 1234;
        h[9] = 0;
        String s = Rules.encodeSteps(h);
        assertEquals("----".repeat(8) + "04d2" + "----".repeat(15), s);
        assertEquals(1234, Rules.sum(h));
        assertEquals(0, Rules.sum(null));
        assertEquals("----".repeat(7) + "000a04d2" + "----".repeat(15), Rules.mergeSteps(s, "----".repeat(7) + "000a0001" + "----".repeat(15)));
        assertEquals(s, Rules.mergeSteps(s, "Unsinn"));
    }

    @Test
    public void schritteJeStundeOhneDoppelte() {
        java.time.ZoneId z = java.time.ZoneId.of("Europe/Berlin");
        long day = java.time.LocalDate.of(2027, 1, 1).atStartOfDay(z).toInstant().toEpochMilli(), m = 60000L;
        // 8:30 bis 9:30 geht über die Stunde; 9:00 bis 10:00 überschneidet sich zur Hälfte; der letzte Eintrag steht doppelt
        Integer[] h = Rules.stepsByHour(List.of(
            new long[] { day + 540 * m, day + 600 * m, 600 },
            new long[] { day + 510 * m, day + 570 * m, 1001 },
            new long[] { day + 720 * m, day + 721 * m, 50 },
            new long[] { day + 720 * m, day + 721 * m, 50 }), z).get("2027-01-01");
        assertEquals(1351, Rules.sum(h));
        assertEquals(801, (h[9] == null ? 0 : h[9]), 1);
        assertEquals(50, (int) h[12]);
        // über Mitternacht
        java.util.Map<String, Integer[]> n = Rules.stepsByHour(List.of(new long[] { day - 30 * m, day + 30 * m, 100 }), z);
        assertEquals(50, Rules.sum(n.get("2026-12-31")));
        assertEquals(50, Rules.sum(n.get("2027-01-01")));
    }

    @Test
    public void pulsFormatWieFitnessHub() {
        Integer[] h = new Integer[24];
        h[0] = 48;
        h[9] = 72;
        h[23] = 181;
        h[5] = 300;
        String s = Rules.encode(h);
        assertEquals("30" + "--".repeat(8) + "48" + "--".repeat(13) + "b5", s);
        assertTrue(Rules.valid(s));
        String there = "--".repeat(8) + "3c40" + "--".repeat(14);
        assertEquals("30" + "--".repeat(7) + "3c48" + "--".repeat(13) + "b5", Rules.merge(s, there));
        assertEquals(s, Rules.merge(s, "Unsinn"));
        assertTrue(Rules.empty("--".repeat(24)));
    }
}
