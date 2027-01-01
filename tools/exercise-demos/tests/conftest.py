import sys
from functools import lru_cache
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))

from demos.rig import Rig  # noqa: E402
from render import Demo  # noqa: E402

EXERCISES = sorted(p.stem for p in (HERE / "definitions").glob("*.json"))


@lru_cache
def the_rig():
    return Rig()


@lru_cache
def the_demo(key):
    return Demo(key, the_rig(), 7)


@pytest.fixture
def rig():
    return the_rig()


@pytest.fixture(params=EXERCISES)
def demo(request):
    """Every exercise that has a definition, in 7 poses. Don't change it: it's shared."""
    return the_demo(request.param)


@pytest.fixture
def squat():
    return the_demo("barbell-back-squat")
