/* Small per-sample loops that numpy cannot vectorise. Built by core.py with: gcc -O2 -shared -fPIC core.c -o libcore.so -lm */
#include <math.h>
#include <stdlib.h>
#include <string.h>

/* Four-pole transistor-ladder low-pass, zero-delay-feedback form (each pole a trapezoidal integrator, the
   feedback loop solved exactly each sample), with a tanh on the loop input so resonance and loud inputs
   saturate the way the real circuit's differential pair does. fc: cutoff in Hz per sample. res: 0..4 (4 = self-oscillation). */
void ladder(const double *in, const double *fc, double res, double drive, double *out, long n, double sr)
{
    double s1 = 0, s2 = 0, s3 = 0, s4 = 0;
    for (long i = 0; i < n; i++) {
        double f = fc[i];
        if (f > 0.45 * sr) f = 0.45 * sr;
        if (f < 10.0) f = 10.0;
        double g = tan(M_PI * f / sr), G = g / (1.0 + g), b = 1.0 - G;
        double G2 = G * G, G3 = G2 * G, G4 = G2 * G2;
        double S = b * (G3 * s1 + G2 * s2 + G * s3 + s4);
        double x = in[i] * drive * (1.0 + 0.5 * res);
        double u = (x - res * S) / (1.0 + res * G4);
        u = tanh(u);
        double v, y;
        v = (u - s1) * G; y = v + s1; s1 = y + v; u = y;
        v = (u - s2) * G; y = v + s2; s2 = y + v; u = y;
        v = (u - s3) * G; y = v + s3; s3 = y + v; u = y;
        v = (u - s4) * G; y = v + s4; s4 = y + v;
        out[i] = y / drive;
    }
}

/* Plate reverberator: the figure-of-eight tank of all-pass diffusers and delays published by J. Dattorro
   ("Effect Design, Part 1", J. Audio Eng. Soc. 45(9), 1997), which was itself drawn from a studio plate unit.
   Mono in, stereo out. Lengths are given for 29761 Hz and scaled to sr. */
typedef struct { double *b; long n, w; } dl;
static void dl_init(dl *d, double len, double sr) { d->n = (long)(len * sr / 29761.0 + 0.5) + 64; d->b = calloc(d->n, sizeof(double)); d->w = 0; }
static inline double dl_rd(dl *d, double delay) {
    double p = (double)d->w - delay; while (p < 0) p += d->n;
    long i = (long)p; double fr = p - i; long j = i + 1; if (j >= d->n) j -= d->n; if (i >= d->n) i -= d->n;
    return d->b[i] + fr * (d->b[j] - d->b[i]);
}
static inline double dl_rdi(dl *d, long delay) { long p = d->w - delay; while (p < 0) p += d->n; return d->b[p]; }
static inline void dl_wr(dl *d, double v) { d->b[d->w] = v; d->w++; if (d->w >= d->n) d->w = 0; }
static inline double apf(dl *d, long len, double g, double x) { double z = dl_rdi(d, len); double v = x - g * z; dl_wr(d, v); return z + g * v; }

void plate(const double *in, double *outl, double *outr, long n, double sr,
           double decay, double damping, double bandwidth, double predelay_s, double mod_depth)
{
    double k = sr / 29761.0;
#define L(x) ((long)((x) * k + 0.5))
    dl pre, a1, a2, a3, a4, m1, d1, p1, d2, m2, d3, p2, d4;
    dl_init(&pre, predelay_s * 29761.0 + 8, sr);
    dl_init(&a1, 142, sr); dl_init(&a2, 107, sr); dl_init(&a3, 379, sr); dl_init(&a4, 277, sr);
    dl_init(&m1, 672 + 40, sr); dl_init(&d1, 4453, sr); dl_init(&p1, 1800, sr); dl_init(&d2, 3720, sr);
    dl_init(&m2, 908 + 40, sr); dl_init(&d3, 4217, sr); dl_init(&p2, 2656, sr); dl_init(&d4, 3163, sr);
    double bw = 0, lp1 = 0, lp2 = 0, fbl = 0, fbr = 0, ph = 0;
    long pd = (long)(predelay_s * sr);
    for (long i = 0; i < n; i++) {
        double x = in[i];
        dl_wr(&pre, x); x = dl_rdi(&pre, pd + 1);
        bw += bandwidth * (x - bw); x = bw;
        x = apf(&a1, L(142), 0.75, x); x = apf(&a2, L(107), 0.75, x);
        x = apf(&a3, L(379), 0.625, x); x = apf(&a4, L(277), 0.625, x);
        ph += 2 * M_PI * 0.9 / sr; if (ph > 2 * M_PI) ph -= 2 * M_PI;
        double ex1 = mod_depth * k * sin(ph), ex2 = mod_depth * k * cos(ph);
        /* left half: fed by input + right half's end */
        double t = x + decay * fbr;
        { double z = dl_rd(&m1, 672 * k + ex1); double v = t + 0.70 * z; dl_wr(&m1, v); t = z - 0.70 * v; }
        dl_wr(&d1, t); t = dl_rdi(&d1, L(4453));
        lp1 += (1.0 - damping) * (t - lp1); t = lp1 * decay;
        t = apf(&p1, L(1800), 0.50, t);
        dl_wr(&d2, t); fbl = dl_rdi(&d2, L(3720));
        /* right half */
        t = x + decay * fbl;
        { double z = dl_rd(&m2, 908 * k + ex2); double v = t + 0.70 * z; dl_wr(&m2, v); t = z - 0.70 * v; }
        dl_wr(&d3, t); t = dl_rdi(&d3, L(4217));
        lp2 += (1.0 - damping) * (t - lp2); t = lp2 * decay;
        t = apf(&p2, L(2656), 0.50, t);
        dl_wr(&d4, t); fbr = dl_rdi(&d4, L(3163));
        outl[i] = 0.6 * (dl_rdi(&d3, L(266)) + dl_rdi(&d3, L(2974)) - dl_rdi(&p2, L(1913)) + dl_rdi(&d4, L(1996))
                         - dl_rdi(&d1, L(1990)) - dl_rdi(&p1, L(187)) - dl_rdi(&d2, L(1066)));
        outr[i] = 0.6 * (dl_rdi(&d1, L(353)) + dl_rdi(&d1, L(3627)) - dl_rdi(&p1, L(1228)) + dl_rdi(&d2, L(2673))
                         - dl_rdi(&d3, L(2111)) - dl_rdi(&p2, L(335)) - dl_rdi(&d4, L(121)));
    }
    free(pre.b); free(a1.b); free(a2.b); free(a3.b); free(a4.b); free(m1.b); free(d1.b); free(p1.b); free(d2.b);
    free(m2.b); free(d3.b); free(p2.b); free(d4.b);
#undef L
}

/* Slow feed-forward compressor (one detector for both channels): the gentle bus levelling of a mix desk. */
void comp(const double *l, const double *r, double *ol, double *orr, long n, double sr,
          double thresh_db, double ratio, double att_s, double rel_s, double knee_db)
{
    double env = 0, a = exp(-1.0 / (att_s * sr)), b = exp(-1.0 / (rel_s * sr));
    for (long i = 0; i < n; i++) {
        double x = fabs(l[i]) > fabs(r[i]) ? fabs(l[i]) : fabs(r[i]);
        env = x > env ? a * env + (1 - a) * x : b * env + (1 - b) * x;
        double db = 20 * log10(env + 1e-9), over = db - thresh_db, gr = 0;
        if (over > knee_db / 2) gr = over * (1 - 1 / ratio);
        else if (over > -knee_db / 2) { double q = over + knee_db / 2; gr = (1 - 1 / ratio) * q * q / (2 * knee_db); }
        double g = pow(10, -gr / 20);
        ol[i] = l[i] * g; orr[i] = r[i] * g;
    }
}
