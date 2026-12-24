# Trains the small model that reads messy sentences. Runs on a laptop in under a minute.
#   meaning: average of open word vectors (minishlab/potion-base-8M, MIT) for every word piece
#   wording: hashed words, word pairs and letter chunks, so slang and typos still count
# Two answers come out: which of the 14 problems it is, and whether it sounds dangerous.
import json, sys, re, zlib, warnings, numpy as np
warnings.filterwarnings('ignore')
from safetensors.numpy import load_file
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold
L = 'tools/lang/'; E = load_file(L + 'potion8m_model.safetensors')['embeddings'].astype('float32'); VOC = json.load(open(L + 'potion8m_tokenizer.json'))['model']['vocab'];
IDS = ['start', 'light', 'brakes', 'hot', 'shake', 'leak', 'smell', 'noise', 'power', 'steer', 'tire', 'ac', 'gear', 'elec']; H = 4096
DIM = 96 # squeeze 256 numbers per word piece down to 96, then to one byte each
keep = sorted({v for k, v in VOC.items() if re.fullmatch(r'(##)?[a-z0-9]+|[^\sa-z0-9]', k) and k.isascii()}); U = E[keep] - 0
_, _, Vt = np.linalg.svd(U.T @ U); U = U @ Vt[:DIM].T; scale = np.abs(U).max(1, keepdims=True); Q = np.round(U / np.maximum(scale, 1e-9) * 127).astype('int8')
Eq = np.zeros((len(E), DIM), 'float32'); Eq[keep] = Q.astype('float32') * scale / 127; KEEP = set(keep); VOC = {k: v for k, v in VOC.items() if v in KEEP}
def pieces(t): # the usual word-piece split: longest known chunk first
    out = []
    for w in re.findall(r"[a-z0-9]+|[^\sa-z0-9]", t.lower().replace('’', "'")):
        i = 0; got = []
        while i < len(w):
            j = len(w)
            while j > i and (('##' if i else '') + w[i:j]) not in VOC: j -= 1
            if j == i: got = []; break
            got.append(VOC[('##' if i else '') + w[i:j]]); i = j
        out += got
    return out
def crc(s): return zlib.crc32(s.encode()) % H
def grams(t):
    w = re.findall(r"[a-z0-9']+", t.lower().replace('’', "'")); out = set(w) | {a + '_' + b for a, b in zip(w, w[1:])}
    for x in w:
        p = '<' + x + '>'; out |= {'#' + p[i:i + n] for n in (3, 4) for i in range(len(p) - n + 1)}
    return out
def feats(texts):
    X = np.zeros((len(texts), DIM + H), 'float32')
    for i, t in enumerate(texts):
        ids = pieces(t)
        if ids: v = Eq[ids].mean(0); X[i, :DIM] = v / max(1e-6, np.linalg.norm(v)) * MEAN
        g = {crc(x) for x in grams(t)}
        if g: X[i, DIM + np.array(sorted(g))] = WORD / np.sqrt(len(g))
    return X
MEAN, WORD = 2.0, 2.2
train = [x for f in ('train1', 'train2') for x in json.load(open(f'data/{f}.json'))]; dev = json.load(open('tests/blind.json'))
drivers = json.load(open('data/drivers_train.json')) # real people, but nobody marked which ones were dangerous
def fit(rows, extra=()):
    X = feats([r['t'] for r in rows]); y = [IDS.index(r['p']) for r in rows]; d = np.array([bool(r['danger']) for r in rows])
    X2 = np.vstack([X, feats([r['t'] for r in extra])]) if len(extra) else X; y2 = np.array(y + [IDS.index(r['p']) for r in extra]); w = np.array([1.] * len(rows) + [.5] * len(extra))
    return LogisticRegression(C=6, max_iter=2000).fit(X2, y2, sample_weight=w), LogisticRegression(C=5, max_iter=2000, class_weight={True: 1.25, False: 1}).fit(X, d)
def score(m, md, rows, name):
    X = feats([r['t'] for r in rows]); P = m.predict_proba(X); D = md.predict_proba(X)[:, 1]; y = [IDS.index(r['p']) for r in rows]; d = np.array([bool(r['danger']) for r in rows])
    ok1 = np.mean([P[i].argmax() == y[i] or IDS[P[i].argmax()] in rows[i].get('alt', []) for i in range(len(y))]); ok3 = np.mean([y[i] in P[i].argsort()[-3:] for i in range(len(y))])
    print(f'{name}: top1 {ok1:.3f} top3 {ok3:.3f}', ' '.join(f'@{t}: recall {np.mean(D[d] > t):.2f} false {np.mean(D[~d] > t):.2f}' for t in (.3, .4, .5)))
    return P, D
def right(m, rows): P = m.predict_proba(feats([r['t'] for r in rows])); return np.mean([IDS[p.argmax()] in [r['p'], *r.get('alt', [])] for p, r in zip(P, rows)])
if __name__ == '__main__':
    real = json.load(open('tests/drivers.json'))
    if '--check' in sys.argv: # honest numbers while developing: blind.json is held out
        for name, ex in (('without real drivers', ()), ('with real drivers', drivers)): m, md = fit(train, ex); score(m, md, dev, f'{DIM}d {name}, blind'); print('   real complaints, unseen car models:', round(right(m, real), 3), 'of', len(real))
    else: # the shipped model also learns from the first blind set; tests/final.json stays sealed for the last score
        m, md = fit(train + dev, drivers); W = np.vstack([m.coef_, md.coef_]); b = np.r_[m.intercept_, md.intercept_]; s = np.abs(W).max(1, keepdims=True); Wq = np.round(W / s * 127).astype('int8')
        order = [k for k, v in sorted(VOC.items(), key=lambda x: x[1])]
        with open('assets/words.bin', 'wb') as f: f.write(Wq.tobytes()); f.write(Q.tobytes()); f.write(scale.astype('<f4').tobytes())
        json.dump({'ids': IDS, 'dim': DIM, 'hash': H, 'mean': MEAN, 'word': WORD, 'scale': [float(x) for x in s[:, 0]], 'bias': [float(x) for x in b], 'vocab': order}, open('assets/words.json', 'w'), separators=(',', ':'))
        import os; print('words.bin', os.path.getsize('assets/words.bin') // 1000, 'KB, words.json', os.path.getsize('assets/words.json') // 1000, 'KB,', len(order), 'word pieces')
        t = ['the thing i press to stop goes to the floor', "it won’t start, just click click click", 'my sis said it smells like a gas station lol']; X = feats(t)
        json.dump([{'t': a, 'p': [round(float(v), 4) for v in p], 'd': round(float(q), 4)} for a, p, q in zip(t, m.predict_proba(X), md.predict_proba(X)[:, 1])], open('tests/parity.json', 'w'))
