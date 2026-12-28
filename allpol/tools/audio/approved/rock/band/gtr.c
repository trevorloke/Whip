/* Electric guitar string and valve-amplifier loops that numpy cannot vectorise.
   Built by guitar.py with: gcc -O2 -shared -fPIC gtr.c -o libgtr.so -lm

   string(): one string as a travelling wave going round a delay line (the Karplus-Strong family, in the extended
   form of Jaffe and Smith, 1983). What goes round is filtered a little on every trip (the string loses its high
   harmonics first), the length of the line follows a pitch curve sample by sample (so a bend, a slide, a hammer-on
   or a finger vibrato is the same vibration changing pitch, not a new note), the string is set going by a pick at
   one place (which removes the harmonics that have a still point there) and is heard by a magnetic pickup at
   another fixed place on the instrument (which removes others, differently at every fret). Two copies a fraction
   of a cent apart stand for the two directions a real string swings in: they drift against each other, so no two
   notes ring the same way.

   All arrays are per sample. f0: pitch in Hz. t60: seconds for the fundamental to die by 60 dB. alp: 0..0.97,
   how much of the top is lost per trip (high = a dead string, or the heel of the hand on the bridge).
   exc: the pick's push, written into the string as it arrives (zero when nothing is picked; guitar.py has already
   subtracted the copy that comes back from the bridge, which is what the pick's place does).
   pu: where the pickup is, as a fraction of the sounding length. */
#include <math.h>
#include <stdlib.h>
#include <string.h>

#define NB 4096

typedef struct { double b[NB]; long w; double z1, ap; } line;

static inline double rd(const line *d, double delay)
{
    /* third-order Lagrange read, `delay` samples behind the write head */
    double p = (double)d->w - delay; long i = (long)floor(p); double f = p - (double)i;
    long i0 = (i - 1) & (NB - 1), i1 = i & (NB - 1), i2 = (i + 1) & (NB - 1), i3 = (i + 2) & (NB - 1);
    double a = d->b[i0], b = d->b[i1], c = d->b[i2], e = d->b[i3];
    return b + 0.5 * f * (c - a + f * (2.0 * a - 5.0 * b + 4.0 * c - e + f * (3.0 * (b - c) + e - a)));
}

void string(const double *f0, const double *t60, const double *alp, const double *exc,
            const double *pu, double *out, long n, double sr, double detune_cents, double mix2)
{
    line *L = calloc(2, sizeof(line));
    double det[2] = {1.0, pow(2.0, detune_cents / 1200.0)};
    double g2[2] = {1.0, mix2};
    for (long i = 0; i < n; i++) {
        double y = 0.0;
        for (int k = 0; k < 2; k++) {
            line *d = &L[k];
            double f = f0[i] * det[k]; if (f < 30.0) f = 30.0; if (f > 0.2 * sr) f = 0.2 * sr;
            double P = sr / f, w0 = 2.0 * M_PI / P;      /* one trip, in samples */
            double a = alp[i]; if (a < 0) a = 0; if (a > 0.97) a = 0.97;
            /* the loss filter (one pole) delays the fundamental a little and weakens it a little: allow for both */
            double sn = sin(w0), cs = cos(w0);
            double pdel = atan2(a * sn, 1.0 - a * cs) / w0;
            double mag = (1.0 - a) / sqrt(1.0 - 2.0 * a * cs + a * a);
            double g = pow(10.0, -3.0 / (f * (k == 0 ? t60[i] : 0.93 * t60[i]))) / mag; if (g > 1.0) g = 1.0;
            double D = P - pdel; if (D < 3.0) D = 3.0;
            double v = rd(d, D);
            d->z1 = (1.0 - a) * v + a * d->z1;
            d->b[d->w & (NB - 1)] = g * d->z1 + exc[i] * (k == 0 ? 1.0 : 0.96);
            d->w++;
            /* pickup: the difference between the wave now and the wave one pickup-distance ago */
            double q = pu[i] * P; if (q < 1.0) q = 1.0; if (q > P - 2.0) q = P - 2.0;
            y += g2[k] * (rd(d, 1.0) - rd(d, 1.0 + q));
        }
        out[i] = y;
    }
    free(L);
}

/* One valve stage with its coupling: gain, a bias that makes the clipping lopsided (even harmonics), a soft knee
   on one side and a harder one on the other, then the bias drifts with the signal (the cathode capacitor charging),
   which is what makes a valve stage give under a hard chord and recover. Run at the oversampled rate. */
void valve(const double *in, double *out, long n, double sr, double gain, double bias, double sag_amount, double sag_time)
{
    double env = 0.0, a = exp(-1.0 / (sag_time * sr)), dc = 0.0, adc = exp(-1.0 / (0.02 * sr));
    for (long i = 0; i < n; i++) {
        double b = bias + sag_amount * env;
        double x = in[i] * gain + b;
        double y = x > 0 ? tanh(x) : tanh(0.72 * x) / 0.72 * 0.9;     /* grid conduction clips one side sooner */
        y -= (b > 0 ? tanh(b) : tanh(0.72 * b) / 0.72 * 0.9);
        env = a * env + (1 - a) * fabs(y);
        dc = adc * dc + (1 - adc) * y;                                 /* the coupling capacitor takes the offset away */
        out[i] = y - dc;
    }
}

/* Power stage and speaker together: a push-pull pair (symmetrical, soft), the supply sagging under a loud chord
   (a slow gain reduction that recovers in about a tenth of a second). */
void power(const double *in, double *out, long n, double sr, double gain, double sag, double att, double rel)
{
    double env = 0.0, a = exp(-1.0 / (att * sr)), r = exp(-1.0 / (rel * sr));
    for (long i = 0; i < n; i++) {
        double g = gain / (1.0 + sag * env);
        double x = in[i] * g;
        double y = x / pow(1.0 + pow(fabs(x), 2.5), 1.0 / 2.5);
        double m = fabs(y);
        env = m > env ? a * env + (1 - a) * m : r * env + (1 - r) * m;
        out[i] = y;
    }
}

/* Rotating-speaker cabinet for the organ: the sound is split at 800 Hz; the treble goes to a horn that spins, the
   bass to a drum that spins more slowly. Each is heard by two microphones a quarter-turn apart: as the horn turns
   towards a microphone the sound gets louder and brighter and rises in pitch (it is moving towards you), then the
   reverse. hrate and drate are turns per second, per sample, so the cabinet can speed up and slow down. */
void rotary(const double *hi, const double *lo, const double *hrate, const double *drate, double *outl, double *outr, long n, double sr)
{
    static double bh[NB], bl[NB];
    memset(bh, 0, sizeof bh); memset(bl, 0, sizeof bl);
    double ph = 0.3, pd = 1.1; long w = 0;
    double lpL = 0, lpR = 0;
    for (long i = 0; i < n; i++) {
        bh[w & (NB - 1)] = hi[i]; bl[w & (NB - 1)] = lo[i];
        ph += 2 * M_PI * hrate[i] / sr; pd += 2 * M_PI * drate[i] / sr;
        for (int c = 0; c < 2; c++) {
            double a = ph + (c ? M_PI / 2 : 0.0), b = pd + (c ? M_PI / 2 : 0.0);
            /* horn: 0.2 m arm -> about 0.6 ms of path change; plus a fixed 1 ms */
            double dh = (1.0 + 0.55 * sin(a)) * 0.001 * sr, dd = (1.5 + 0.25 * sin(b)) * 0.001 * sr;
            double p = (double)w - dh; long j = (long)floor(p); double f = p - j;
            double h = bh[j & (NB - 1)] * (1 - f) + bh[(j + 1) & (NB - 1)] * f;
            p = (double)w - dd; j = (long)floor(p); f = p - j;
            double l = bl[j & (NB - 1)] * (1 - f) + bl[(j + 1) & (NB - 1)] * f;
            double facing = 0.5 * (1 + cos(a));                 /* 1 when the horn points at the microphone */
            double gh = 0.45 + 0.55 * facing, gl = 0.80 + 0.20 * 0.5 * (1 + cos(b));
            /* off-axis the horn is duller: blend with a low-passed copy */
            double *lp = c ? &lpR : &lpL; *lp += 0.25 * (h - *lp);
            double hh = facing * h + (1 - facing) * (0.35 * h + 0.65 * *lp);
            double o = gh * hh + gl * l;
            if (c) outr[i] = o; else outl[i] = o;
        }
        w++;
    }
}
