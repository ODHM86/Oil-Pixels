"""Standard-library contract checks. Pass --native for real solver and I/O tests."""
import sys
from pathlib import Path
# Avoid shadowing the standard-library platform and http modules.
sys.path[:] = [p for p in sys.path if Path(p).resolve() != Path(__file__).resolve().parent]
import json
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
BRIDGE = ROOT / "tools/python"
sys.path.insert(0, str(BRIDGE))
import oil_pixels_bridge as bridge

NATIVE = "--native" in sys.argv
if NATIVE:
    sys.argv.remove("--native")
HYDRATE = json.loads((BRIDGE / "hydrate.json").read_text())


class BridgeTests(unittest.TestCase):
    def test_fallback(self):
        with patch.object(bridge.metadata, "version", side_effect=bridge.metadata.PackageNotFoundError):
            out = bridge.run(HYDRATE)
            self.assertEqual(out["status"], "fallback-contract")
            self.assertIsNone(out["result"])
            self.assertNotEqual(out["run_id"], bridge.run(HYDRATE)["run_id"])

    def test_errors(self):
        with self.assertRaises(ValueError):
            bridge.run({"operation": "command", "inputs": {}})
        for values in ({"temperature_K": 0}, {"mole_fraction": {"methane": 1}}, {"pressure_psi": 100}):
            with self.assertRaises(ValueError):
                bridge.run(dict(HYDRATE, inputs={**HYDRATE["inputs"], **values}))
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "case.GRDECL").write_text("INCLUDE\n'other.txt' /")
            (root / "link.GRDECL").symlink_to(root / "case.GRDECL")
            for name in ("../outside", "link.GRDECL", "case.GRDECL", "case.DATA"):
                with self.assertRaises(ValueError):
                    bridge.run({"operation": "grid", "inputs": {"file": name, "length_unit": "m"}}, root)

    def test_summary(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "case.csv"
            path.write_text("TIME (d),FOPR (STB/d),FWPR (bbl/d),FWIR (bbl/d),FPR (psia),FOPT (STB),FWPT (bbl),FWIT (bbl)\n1,10,20,30,100,10,20,30\n")
            out = bridge.run({"operation": "summary", "inputs": {"file": path.name}}, path.parent)
            self.assertAlmostEqual(out["result"]["last"]["FPR (bara)"], 6.8947573)
            self.assertAlmostEqual(out["result"]["last"]["FOPT (Sm³)"], 1.58987295)

    @unittest.skipUnless(NATIVE,"Optional native packages")
    def test_thermo(self):
        actual = bridge.run(HYDRATE)
        self.assertAlmostEqual(actual["result"]["hydrate_onset_K"],288.877,delta=.1)
        phases = bridge.run(dict(HYDRATE,operation="flash"))["result"]["phases"]
        self.assertAlmostEqual(sum(row["mole_fraction"] for row in phases),1)
        wax=bridge.run(json.loads((BRIDGE/"wax.json").read_text()))["result"]
        self.assertAlmostEqual(wax["first_below_or_at_WAT_m"],3125,delta=125)
        self.assertAlmostEqual(wax["profile"][-1]["pressure_bara"],49.0568,delta=.1)

    @unittest.skipUnless(NATIVE,"Optional native packages")
    def test_files(self):
        import numpy as np
        import segyio
        import lasio
        import xtgeo
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            segyio.tools.from_array(str(root/"line.sgy"),np.arange(48,dtype=np.float32).reshape(2,3,8),dt=2000)
            traces=bridge.run({"operation":"segy","inputs":{"file":"line.sgy"}},root)["result"]
            self.assertEqual((traces["trace_count"],traces["binary_interval_us"]),(6,2000))
            grid=xtgeo.create_box_grid((2,3,4),increment=(10,20,5))
            grid.to_file(root/"test.grdecl",fformat="grdecl")
            got=bridge.run({"operation":"grid","inputs":{"file":"test.grdecl","length_unit":"m"}},root)["result"]
            self.assertAlmostEqual(got["bulk_volume_m3"],24000)
            log=lasio.LASFile()
            for key, values, unit in [("DEPT",[100,101],"FT"),("GR",[50,100],"API"),
                                      ("PHIE",[20,25],"%"),("ILD",[10,0],"OHMM")]:
                log.append_curve(key,np.array(values,dtype=float),unit=unit)
            log.write(str(root/"test.las"),version=2.0)
            params={"file":"test.las","clean_API":20,"shale_API":120,"a":1,"m":2,"n":2,"Rw_ohm_m":.1}
            qc=bridge.run({"operation":"las","inputs":params},root)["result"]
            self.assertEqual(qc["valid"],1)
            self.assertAlmostEqual(qc["preview"][0]["Archie_Sw_unclipped"],.5)
            self.assertAlmostEqual(qc["preview"][0]["Vsh"],.3)


if __name__=="__main__":
    unittest.main()
