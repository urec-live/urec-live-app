"""The figure's shorts: fitted athletic shorts cut from the body's own surface.

They follow the posed body, so they need no skinning of their own: the body under them is smoothed (cloth
bridges the creases that skin falls into) and moved outwards, a little more towards the hems."""
import numpy as np
import scipy.sparse as sp

from .rig import normals

WAIST, HEM = 1.075, 0.705              # height of the waistband and the hems at the back, in the rest pose


class Shorts:
    def __init__(self, rig):
        self.rig = rig
        rings = list(self._rings(rig))
        inside = self._between(rig, rings)
        faces = rig.quads[inside]
        self.under = np.unique(faces)                                       # body vertex under each shorts vertex
        number = np.full(len(rig.rest), -1)
        number[self.under] = np.arange(len(self.under))
        self.quads = number[faces]
        n = len(self.under)
        # steps from the nearest edge, so that the body is only hidden well inside the cloth
        e = np.unique(np.sort(np.vstack([self.quads[:, [i, (i + 1) % 4]] for i in range(4)]), 1), axis=0)
        A = sp.coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr()
        self.average = sp.diags(1 / np.asarray(A.sum(1)).ravel()) @ A
        self.rings = [number[r] for r in rings]
        steps = np.full(n, 99)
        front = np.zeros(n, bool)
        front[np.concatenate(self.rings)] = True
        for k in range(12):
            steps[front & (steps == 99)] = k
            front |= (A @ front) > 0
        self.steps = steps
        self.hidden = np.where(inside)[0][(steps[self.quads] >= 3).all(1)]  # body faces that the shorts cover
        # the hems are closed: the same ring again, just under the skin
        self.hem_quads, count = [], n
        for r in self.rings:
            lip = count + np.arange(len(r))
            count += len(r)
            strip = np.stack([r, np.roll(r, -1), np.roll(lip, -1), lip], 1)
            self.hem_quads.append(strip)
        self.size = count
        self.faces = np.vstack([self.quads] + self.hem_quads)
        rest = rig.rest[self.under]
        down = np.clip((rest[:, 2].max() - rest[:, 2]) / (WAIST - HEM), 0, 1)
        self.room = 0.0045 + 0.0035 * down ** 2                             # metres between skin and cloth
        band = (steps <= 2) & (rest[:, 2] > 0.9)
        self.room[band] += 0.0015                                           # the waistband stands out a little
        self.band = band

    @staticmethod
    def _rings(rig):
        """The closed, level edge loops nearest to the waist and to both hems."""
        v = rig.rest
        near = Shorts._walk(rig)[0]
        for side, height in ((0, WAIST), (1, HEM), (-1, HEM)):
            if side:
                s = "L" if side > 0 else "R"
                hip, knee = rig.joint(f"upperleg01.{s}"), rig.joint(f"lowerleg01.{s}")
                centre = hip + (knee - hip) * (hip[2] - height) / (hip[2] - knee[2])
                back = (side * v[:, 0] > 0.02) & (np.abs(v[:, 0] - centre[0]) < 0.02) & (v[:, 1] > centre[1] + 0.03)
            else:
                back = (np.abs(v[:, 0]) < 1e-4) & (np.abs(v[:, 2] - height) < 0.05)
                back &= v[:, 1] > v[back, 1].mean()                        # and not the belly
            tries = np.where(back & (np.abs(v[:, 2] - height) < 0.05))[0]
            for i in tries[np.argsort(np.abs(v[tries, 2] - height))]:
                j = max(near[i], key=lambda k: (v[k, 0] - v[i, 0]) * (side or 1) / np.linalg.norm(v[k] - v[i]))
                ring = Shorts._ring(rig, i, j)
                if ring is not None and np.ptp(v[ring, 2]) < 0.06 and np.ptp(v[ring, 0]) > 0.1:
                    yield ring
                    break
            else:
                raise ValueError("no closed edge loop round the body there; move WAIST or HEM")

    @staticmethod
    def _walk(rig):
        """Each vertex's neighbours and each edge's faces."""
        if not hasattr(rig, "walk"):
            near, faces = {}, {}
            for i, f in enumerate(rig.quads.tolist()):
                for k in range(4):
                    p, q = f[k], f[(k + 1) % 4]
                    near.setdefault(p, set()).add(q)
                    near.setdefault(q, set()).add(p)
                    faces.setdefault((min(p, q), max(p, q)), set()).add(i)
            rig.walk = near, faces
        return rig.walk

    @staticmethod
    def _ring(rig, a, b):
        """The closed edge loop through a and b, or None."""
        near, faces = Shorts._walk(rig)
        ring = [int(a), int(b)]
        while len(ring) < 400:
            u, v = ring[-2:]
            here = faces[min(u, v), max(u, v)]
            ahead = [w for w in near[v] if w != u and not here & faces[min(v, w), max(v, w)]]
            if len(near[v]) != 4 or len(ahead) != 1:
                return None
            if ahead[0] == ring[0]:
                return np.array(ring)
            ring.append(ahead[0])
        return None

    @staticmethod
    def _between(rig, rings):
        """The body's faces enclosed by the three rings."""
        _, faces = Shorts._walk(rig)
        walls = {(min(a, b), max(a, b)) for r in rings for a, b in zip(r.tolist(), np.roll(r, -1).tolist())}
        centre = rig.rest[rig.quads].mean(1)
        start = int(np.argmin(np.linalg.norm(centre - [0, -0.1, 0.92], axis=1)))
        seen, todo = {start}, [start]
        while todo:
            f = rig.quads[todo.pop()].tolist()
            for k in range(4):
                e = (min(f[k], f[(k + 1) % 4]), max(f[k], f[(k + 1) % 4]))
                for g in () if e in walls else faces[e]:
                    if g not in seen:
                        seen.add(g)
                        todo.append(g)
        inside = np.zeros(len(rig.quads), bool)
        inside[list(seen)] = True
        return inside

    def drape(self, body):
        """The shorts' vertices for a posed body."""
        skin = body[self.under]
        out = normals(body, self.rig.quads, self.rig.tris)[self.under]
        edge = np.clip(self.steps / 4, 0, 1)[:, None]                        # the hems keep their shape
        cloth = skin + out * self.room[:, None]
        for _ in range(30):
            cloth = cloth + 0.5 * (0.25 + 0.75 * edge) * (self.average @ cloth - cloth)
        n = self._normals(cloth)
        for _ in range(3):
            # smoothing shrinks the cloth, so move it back out to at least its distance from the skin
            short = self.room - np.einsum("ij,ij->i", cloth - skin, n)
            cloth = cloth + n * np.maximum(short, 0)[:, None]
            push = self.average @ cloth - cloth
            cloth = cloth + 0.5 * edge * push
            n = self._normals(cloth)
        cloth = cloth + n * np.maximum(self.room * 0.8 - np.einsum("ij,ij->i", cloth - skin, n), 0)[:, None]
        lips = [skin[r] - out[r] * 0.002 for r in self.rings]
        return np.vstack([cloth] + lips)

    def over(self, amount):
        """A value per body vertex, carried over to the shorts that cover it."""
        on = np.asarray(amount)[self.under]
        return np.concatenate([on] + [on[r] for r in self.rings])

    def _normals(self, cloth):
        return normals(cloth, self.quads)
