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
    public void morgensHaeufigerSonstStuendlich() {
        assertTrue(Rules.due(6, 15 * 60000L));
        assertFalse(Rules.due(14, 15 * 60000L));
        assertTrue(Rules.due(14, 60 * 60000L));
        assertFalse(Rules.due(2, 15 * 60000L));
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
