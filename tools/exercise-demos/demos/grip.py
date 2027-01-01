"""Hands that hold a round bar: every finger joint curls until it touches, and the thumb closes round the
other side. The arm then follows from where the bar is."""
from __future__ import annotations

import numpy as np
from scipy.optimize import least_squares

from .rig import SIDES, X, Y, Arm, Rig, cross, frame, length, turn, unit

# Which way the index-finger side of the left hand points along the bar. The right hand mirrors it.
GRIPS = {"overhand": -X, "underhand": X, "neutral": -Y}
MOST = {1: 92, 2: 112, 3: 72}             # degrees each finger joint may curl


class Grip:
    """`radius` is the bar's. `deep` is how far from the knuckles towards the wrist the bar lies, and `slant`
    how many degrees it runs diagonally over the palm, nearer the wrist at the thumb."""

    def __init__(self, rig: Rig, radius: float, deep=0.012, slant=0.0):
        self.rig, self.radius = rig, radius
        self.hand = {s: self._close(s, deep, np.radians(slant)) for s in SIDES}

    # ------------------------------------------------------------ closing the hand, in rest axes

    def _flesh(self, s, bone, start, end):
        """From the middle of a finger bone to the skin on the palm's side."""
        rig = self.rig
        palm = rig.hand_axes(s)["palm"]
        v = rig.rest[rig.weights[:, rig.ix[bone]] > 0.5]
        d = unit(end - start)
        t = (v - start) @ d
        v = v[(t > 0.2 * np.linalg.norm(end - start)) & (t < 0.8 * np.linalg.norm(end - start))]
        p = unit(palm - d * (palm @ d))
        return float(np.percentile((v - start) @ p, 92)) if len(v) else 0.008

    def _close(self, s, deep, slant):
        rig, axes = self.rig, self.rig.hand_axes(s)
        along, across, palm, knuckles = axes["along"], axes["across"], axes["palm"], axes["knuckles"]
        wrist = rig.joint(f"wrist.{s}")
        middle = knuckles[1:3].mean(0)
        bar, square = across * np.cos(slant) - along * np.sin(slant), along * np.cos(slant) + across * np.sin(slant)
        # the palm's skin just behind the knuckles
        v = rig.rest - middle
        v = v[(np.abs(v @ across) < 0.02) & (v @ along > -0.022) & (v @ along < 0.0) & (np.abs(v @ palm) < 0.04)]
        flesh = float(np.percentile(v @ palm, 95))
        centre = middle - along * deep + palm * (self.radius + flesh - 0.005)
        curls, joints = {}, {}

        def clearance(a, b, need):
            """Room between a finger bone and the bar, across the bar."""
            a, b = (q - bar * (q @ bar) for q in (a - centre, b - centre))
            t = np.clip(-(a @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
            return np.linalg.norm(a + t * (b - a)) - need
        for f in (2, 3, 4, 5):
            names = [f"finger{f}-{k}.{s}" for k in (1, 2, 3)]
            i = [rig.ix[n] for n in names]
            ends = [rig.head[i[0]], rig.head[i[1]], rig.head[i[2]], rig.tail[i[2]]]
            g, at = np.eye(3), ends[0]
            for k in (1, 2, 3):
                bone = ends[k] - ends[k - 1]
                # the finger closes square to the bar: turn out most of its spread at the knuckle
                spread = np.eye(3)
                if k == 1:
                    flat = bone - palm * (bone @ palm)
                    lean = np.degrees(np.arcsin(unit(flat) @ across))
                    spread = turn(np.cross(across, along), 0.8 * lean)
                    if abs(unit(spread @ flat) @ across) > abs(unit(flat) @ across):
                        spread = spread.T
                axis = unit(np.cross(along, palm))      # turns the fingers towards the palm
                need = self.radius + self._flesh(s, names[k - 1], ends[k - 1], ends[k]) - 0.001
                best = 0.0
                for a in np.arange(0, MOST[k] + 0.5, 0.5):
                    curl = turn(g.T @ axis, a) @ spread
                    if clearance(at, at + g @ curl @ bone, need) < 0 and a > 2:
                        break
                    best = a
                curl = turn(g.T @ axis, best) @ spread
                curls[names[k - 1]] = curl
                g = g @ curl
                at = at + g @ bone
                joints[f, k] = best
        curls.update(self._thumb(s, centre, bar, square, palm))
        return dict(centre=centre, wrist=wrist, bar=bar, square=square, palm=palm, curls=curls, joints=joints)

    def _thumb(self, s, centre, across, along, palm):
        """The thumb lies round the bar next to the index finger. `across` is the bar's own direction."""
        rig = self.rig
        names = [f"finger1-{k}.{s}" for k in (1, 2, 3)]
        i = [rig.ix[n] for n in names]
        joint = [rig.head[i[0]], rig.head[i[1]], rig.head[i[2]], rig.tail[i[2]]]
        flesh = [self._flesh(s, names[k], joint[k], joint[k + 1]) for k in (1, 2)]
        bend = unit(np.cross(joint[2] - joint[1], np.cross(along, across) if s == "L" else np.cross(across, along)))
        index = (rig.head[rig.ix[f"finger2-1.{s}"]] - centre) @ across

        def chain(x):
            g1 = turn(x[:3] if np.linalg.norm(x[:3]) > 1e-9 else X, np.degrees(np.linalg.norm(x[:3])))
            c2, c3 = turn(bend, np.degrees(x[3])), turn(bend, np.degrees(x[4]))
            p1 = joint[0] + g1 @ (joint[1] - joint[0])
            p2 = p1 + g1 @ c2 @ (joint[2] - joint[1])
            p3 = p2 + g1 @ c2 @ c3 @ (joint[3] - joint[2])
            return (g1, c2, c3), (p1, p2, p3)

        def polar(p):
            q = p - centre
            return np.array([q @ along, q @ palm, q @ across])

        def cost(x):
            _, (p1, p2, p3) = chain(x)
            out = []
            for a, b, t, w in ((p1, p2, flesh[0], 1), (p2, p3, flesh[1], 1)):
                for u in (0.35, 0.7, 1.0):
                    q = polar(a + u * (b - a))
                    out.append(w * 60 * min(np.hypot(q[0], q[1]) - (self.radius + t), 0))      # never inside
                q = polar((a + b) / 2)
                out.append(25 * (np.hypot(q[0], q[1]) - (self.radius + t)))
            tip = polar(p3)
            out += [14 * (tip[2] - index - 0.016), 10 * (polar(p2)[2] - index - 0.024)]
            out.append(0.9 * (np.arctan2(tip[0], tip[1]) - np.radians(20)))                    # past the far side
            out += list(0.10 * x[:3]) + [0.05 * (x[3] - 0.5), 0.05 * (x[4] - 0.7)]
            out += [3 * min(x[3] + 0.1, 0), 3 * max(x[3] - 1.1, 0), 3 * min(x[4], 0), 3 * max(x[4] - 1.3, 0)]
            out.append(3 * max(np.linalg.norm(x[:3]) - 1.0, 0))
            return np.array(out)
        starts = [np.array([*(a * across + b * along + c * palm), 0.5, 0.7]) for a in (-.6, 0, .6) for b in (-.6, 0, .6) for c in (-.4, .4)]
        x = min((least_squares(cost, x0, max_nfev=60) for x0 in starts), key=lambda r: r.cost).x
        return dict(zip(names, chain(x)[0]))

    # ------------------------------------------------------------ putting the hand on a bar

    def hold(self, pose, s, point, bar, elbow, stack=0.5):
        """Closes hand `s` on the bar at `point` (on its axis, under the middle of the hand) and bends the
        arm to fit. `bar` is the bar's direction towards the index finger, `elbow` where the elbow points.
        `stack` tilts the hand: 0 keeps it straight on the forearm, 1 puts the bar right over the forearm.
        Returns the trunk and this arm, solved."""
        rig, h = self.rig, self.hand[s]
        bar, point = unit(bar), np.asarray(point, float)
        reach = h["centre"] - h["wrist"]
        tilt = np.degrees(np.arctan2(reach @ h["palm"], reach @ h["square"])) * stack
        rest = frame(h["bar"], h["square"])
        ahead = unit(np.asarray(elbow, float) * -1)
        pose.fingers[s] = h["curls"]
        for _ in range(12):
            flat = unit(ahead - bar * (ahead @ bar))
            palm = cross(flat, bar) if s == "L" else cross(bar, flat)
            along = flat * np.cos(np.radians(tilt)) - palm * np.sin(np.radians(tilt))
            hand = frame(bar, along) @ rest.T
            pose.arms[s] = Arm(point - hand @ reach, hand, np.asarray(elbow, float))
            solved = rig.solve(pose, s)
            now = unit(solved.at[rig.ix[f"wrist.{s}"]] - solved.at[rig.ix[f"lowerarm01.{s}"]])
            if length(now - ahead) < 1e-4:
                break
            ahead = now
        return solved

    def held_at(self, solved, s):
        """Where the middle of the closed hand really is, to compare with the bar."""
        h, i = self.hand[s], self.rig.ix[f"wrist.{s}"]
        return solved.at[i] + solved.turn[i] @ (h["centre"] - h["wrist"]), solved.turn[i] @ h["bar"]
