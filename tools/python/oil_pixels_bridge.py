"""One bounded JSON request per invocation. No scripts, plugins or remote input.

Import run(request, trusted_dir) from a notebook, or pipe JSON to this script.
All physical quantities carry their canonical units in the field names. A
missing optional backend yields no numerical results, never a simulated value.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import importlib.metadata as metadata
import json
import math
import re
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path

MODULE = "python-flow-geophysics-bridge"
VERSION = "1.0.0"
PACKAGES = {
    "hydrate": ["neqsim", "jpype1"], "flash": ["neqsim", "jpype1"],
    "wax": ["thermo", "fluids"], "pipeline": ["thermo", "fluids"],
    "segy": ["segyio", "numpy"], "las": ["lasio", "numpy"],
    "grid": ["xtgeo", "numpy"], "summary": [],
}
SUFFIXES = {
    "segy": (".sgy", ".segy"), "las": (".las",),
    "grid": (".grdecl", ".egrid"), "summary": (".csv",),
}


def number(value, lo, hi):
    if type(value) not in (float, int) or not math.isfinite(value) or not lo <= value <= hi:
        raise ValueError(f"Expected a finite number from {lo} to {hi}.")
    return float(value)


def exact(d, names):
    if not isinstance(d, dict) or set(d) != set(names):
        raise ValueError("Expected exactly these fields: " + ", ".join(names))


def file_input(root, name, task):
    """Allow a single regular basename under an operator-controlled directory."""
    if root is None or not isinstance(name, str) or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]{0,126}', name):
        raise ValueError("Supply a trusted directory and plain local file name.")
    path = Path(root).resolve(strict=True) / name
    if path.suffix.lower() not in SUFFIXES[task] or path.is_symlink() or not path.is_file():
        raise ValueError("Unsupported input, missing file or symbolic link.")
    limit = 128 if task == "segy" else 32
    if not 0 < path.stat().st_size <= limit * 1024 * 1024:
        raise ValueError(f"Input must fit within {limit} MiB.")
    if path.suffix.lower() == ".grdecl":
        content = path.read_text("ascii")
        if re.search(r"\b(INCLUDE|PYACTION|PYINPUT|IMPORT)\b", content, re.I):
            raise ValueError("Use a self-contained geometry file.")
    return path


def composition(d, hydrate):
    exact(d, ["temperature_K", "pressure_bara", "mole_fraction"])
    t = number(d["temperature_K"], 250, 400)
    p = number(d["pressure_bara"], 1, 300)
    z = d["mole_fraction"]
    if not isinstance(z, dict) or not set(z) <= {"methane", "ethane", "propane", "CO2", "nitrogen", "water"}:
        raise ValueError("Unsupported gas component.")
    if abs(sum(number(x, 0, 1) for x in z.values()) - 1) > 1e-8 or z.get("methane", 0) <= 0:
        raise ValueError("Supply methane and component fractions summing to one.")
    if hydrate and z.get("water", 0) <= 0:
        raise ValueError("Hydrate equilibrium requires water.")
    return t, p, z


def thermodynamics(inputs, hydrate):
    """Equinor NeqSim SRK-CPA, zero inhibitors. All pressures are absolute."""
    t, p, z = composition(inputs, hydrate)
    from neqsim import jneqsim
    fluid = jneqsim.thermo.system.SystemSrkCPAstatoil(t, p)
    for name, fraction in sorted(z.items()):
        if fraction:
            fluid.addComponent(name, float(fraction))
    fluid.setMixingRule(10)
    ops = jneqsim.thermodynamicoperations.ThermodynamicOperations(fluid)
    if hydrate:
        fluid.setHydrateCheck(True)
        ops.hydrateFormationTemperature()
        onset = number(float(fluid.getTemperature()), 200, 350)
        return {"hydrate_onset_K": onset, "temperature_minus_onset_K": t - onset,
                "model": "SRK-CPA", "scope": "equilibrium only, no kinetic prediction"}
    fluid.setMultiPhaseCheck(True)
    ops.TPflash()
    fluid.init(3)
    phases = []
    for index in range(fluid.getNumberOfPhases()):
        phase = fluid.getPhase(index)
        phases.append({"type": str(phase.getType().toString()),
                       "mole_fraction": float(phase.getBeta()), "Z": float(phase.getZ())})
    if abs(sum(row["mole_fraction"] for row in phases) - 1) > 1e-6:
        raise ValueError("Phase fractions do not close.")
    return {"model": "SRK-CPA", "phases": phases}


def profile(d, wax):
    """Segmented horizontal Darcy loss and bulk heat exchange, liquid proxy only."""
    limits = {"length_m": (1, 100000), "diameter_m": (.01, 2), "roughness_m": (0, .002),
              "mass_kg_s": (.001, 500), "pressure_bara": (1, 300),
              "temperature_K": (260, 390), "ambient_K": (260, 390), "U_W_m2_K": (0, 500)}
    if wax:
        limits["measured_WAT_K"] = (260, 390)
    exact(d, limits)
    x = {k: number(d[k], *bounds) for k, bounds in limits.items()}
    from fluids import Reynolds, friction_factor
    from thermo import Chemical
    dx, diameter, mass = x["length_m"] / 40, x["diameter_m"], x["mass_kg_s"]
    t, p, ambient = x["temperature_K"], x["pressure_bara"] * 1e5, x["ambient_K"]
    rows, first = [], None
    for i in range(41):
        liquid = Chemical("n-decane", T=t, P=p)
        if liquid.phase != "l":
            raise ValueError("Liquid proxy left its single-phase range.")
        speed = mass / (liquid.rho * math.pi * diameter ** 2 / 4)
        re_num = Reynolds(V=speed, D=diameter, rho=liquid.rho, mu=liquid.mu)
        darcy = friction_factor(Re=re_num, eD=x["roughness_m"] / diameter)
        row = {"distance_m": i * dx, "temperature_K": t, "pressure_bara": p / 1e5,
               "viscosity_Pa_s": liquid.mu, "Re": re_num, "Darcy_f": darcy}
        if wax:
            row["bulk_minus_measured_WAT_K"] = t - x["measured_WAT_K"]
            if t <= x["measured_WAT_K"] and first is None:
                first = i * dx
        rows.append(row)
        if i == 40:
            break
        p -= darcy * dx / diameter * liquid.rho * speed ** 2 / 2
        if p <= 0:
            raise ValueError("Nonpositive outlet pressure. Revisit flow and diameter.")
        t = ambient + (t - ambient) * math.exp(-x["U_W_m2_K"] * math.pi * diameter * dx / (mass * liquid.Cp))
    result = {"proxy": "liquid n-decane", "profile": rows}
    if wax:
        result.update(first_below_or_at_WAT_m=first, scope="screen only, no wax composition or deposition rate")
    return result


def seismic(path):
    """Sample up to 64 evenly spaced SEG-Y traces and report RMS by trace."""
    import numpy as np
    import segyio
    with segyio.open(str(path), "r", ignore_geometry=True) as traces:
        count = traces.tracecount
        if count < 1 or not 1 <= len(traces.samples) <= 100000:
            raise ValueError("Empty or unsupported SEG-Y trace length.")
        preview = []
        for i in np.linspace(0, count - 1, min(count, 64), dtype=int):
            data = traces.trace[int(i)].astype(float)
            header = traces.header[int(i)]
            preview.append({"trace": int(i), "inline": int(header[segyio.TraceField.INLINE_3D]),
                            "crossline": int(header[segyio.TraceField.CROSSLINE_3D]),
                            "rms": float(np.sqrt(np.mean(data ** 2)))})
        return {"trace_count": count, "samples_per_trace": len(traces.samples),
                "binary_interval_us": int(traces.bin[segyio.BinField.Interval]), "preview": preview}


def log_qc(path, d):
    """Linear gamma-ray shale estimate and Archie clean-rock saturation QC."""
    import lasio
    import numpy as np
    log = lasio.read(str(path))
    source = {}
    for role, aliases in {"GR":["GR", "GAM", "CGR"], "PHI":["PHIE", "PHIT", "PHI"], "RT":["RT", "RDEP", "ILD"]}.items():
        match = next((alias for alias in aliases if alias in log.keys()), None)
        if match is None:
            raise ValueError("Map missing log curve " + role)
        source[role] = match
    def read(role, units):
        name = source[role]
        unit = str(log.curves[name].unit).upper().strip()
        if unit not in units:
            raise ValueError("Confirm LAS units for " + name)
        return np.asarray(log[name], dtype=float) / (100 if unit in ("%", "PCT") else 1)
    gr = read("GR", {"API","GAPI"})
    phi = read("PHI", {"V/V", "FRAC", "%", "PCT", "DEC"})
    rt = read("RT", {"OHMM", "OHM.M", "OHM-M", "OHM*M"})
    depth_unit = str(log.curves[0].unit).upper()
    if depth_unit not in {"M","F","FT"}:
        raise ValueError("Confirm LAS depth units.")
    depth = np.asarray(log.index, dtype=float) * (1 if depth_unit == "M" else .3048)
    ok = np.isfinite(gr) & np.isfinite(phi) & np.isfinite(rt) & np.isfinite(depth) & (phi > 0) & (phi <= 1) & (rt > 0)
    if not np.any(ok):
        raise ValueError("No usable GR, porosity and resistivity pairs.")
    vsh = np.clip((gr[ok]-d["clean_API"])/(d["shale_API"]-d["clean_API"]), 0, 1)
    sw = (d["a"]*d["Rw_ohm_m"] / (phi[ok]**d["m"] * rt[ok]))**(1/d["n"])
    subset = np.linspace(0, len(sw)-1, min(len(sw),1000), dtype=int)
    depth, phi = depth[ok], phi[ok]
    rows = [{"depth_m": float(depth[i]), "porosity": float(phi[i]),
             "Vsh": float(vsh[i]), "Archie_Sw_unclipped": float(sw[i])} for i in subset]
    return {"mapping":source, "valid":int(ok.sum()), "excluded":int((~ok).sum()),
            "Sw_above_one":int((sw>1).sum()),"preview":rows}


def grid_qc(path):
    """Volume and one corner-point cell centre from a trusted metric grid."""
    import xtgeo
    import numpy as np
    grid = xtgeo.grid_from_file(path, fformat=path.suffix[1:].lower())
    volume = grid.get_bulk_volume().values
    cells = np.flatnonzero(~np.ma.getmaskarray(volume))
    if not len(cells):
        raise ValueError("No active cells.")
    ijk = np.unravel_index(cells[0],volume.shape)
    return {"dimensions":list(map(int, grid.dimensions)),"active_cells":int(len(cells)),
            "bulk_volume_m3":float(volume.sum()),
            "first_active_centre_m":[float(axis.values[ijk]) for axis in grid.get_xyz()]}


def summary(path):
    """Read a metric or field Oil Pixels Flow CSV. Normalize to METRIC."""
    fields = ["FOPR","FWPR","FWIR","FPR","FOPT","FWPT","FWIT"]
    metric = ["Sm³/d","Sm³/d","Sm³/d","bara","Sm³","Sm³","Sm³"]
    field = ["STB/d","bbl/d","bbl/d","psia","STB","bbl","bbl"]
    rows = []
    with path.open(encoding="utf-8-sig",newline="") as stream:
        reader = csv.reader(stream)
        header = next(reader, [])
        def expected(units):
            return ["TIME (d)"]+[f"{k} ({u})" for k,u in zip(fields,units)]
        if header not in [expected(metric),expected(field)]:
            raise ValueError("Use the original Oil Pixels Results CSV headers.")
        scale = [1]*8 if header==expected(metric) else [1]+[.158987294928]*3+[.06894757293168]+[.158987294928]*3
        for line in reader:
            if len(rows)>=10000 or len(line)!=8:
                raise ValueError("Check the OPM summary shape.")
            values=[number(float(x),-1e14,1e14)*s for x,s in zip(line,scale)]
            if values[0]<0 or (rows and values[0]<rows[-1][0]):
                raise ValueError("Use nondecreasing elapsed days.")
            rows.append(values)
    if not rows:
        raise ValueError("No summary records.")
    return {"samples":len(rows),"last":dict(zip(expected(metric),rows[-1]))}


def run(request, trusted_dir=None):
    """Dispatch by fixed operation. A UUID tracks each invocation separately."""
    exact(request, ["operation", "inputs"])
    op, d = request["operation"], request["inputs"]
    if not isinstance(op,str) or op not in PACKAGES or not isinstance(d,dict):
        raise ValueError("Use a documented operation and a JSON input object.")
    snapshot = json.dumps(request,sort_keys=True,separators=(",",":"),allow_nan=False).encode()
    record = {"run_id":str(uuid.uuid4()), "module":MODULE, "version":VERSION,
              "time_utc":datetime.now(timezone.utc).isoformat(), "inputs":d, "operation":op,
              "request_sha256":hashlib.sha256(snapshot).hexdigest(),"packages":{}}
    if op in SUFFIXES:
        if op=="las":
            exact(d, ["file","clean_API","shale_API","Rw_ohm_m","a","m","n"])
            if number(d["clean_API"],0,500)>=number(d["shale_API"],0,500):
                raise ValueError("Shale gamma must exceed clean gamma.")
            for key in ["Rw_ohm_m","a","m","n"]:
                number(d[key],.0001,10)
        elif op=="grid":
            exact(d, ["file","length_unit"])
            if d["length_unit"] != "m":
                raise ValueError("Confirm all three grid axes are in metres.")
        else:
            exact(d, ["file"])
        source = file_input(trusted_dir,d["file"],op)
        with source.open("rb") as file:
            record["file_sha256"] = hashlib.file_digest(file,"sha256").hexdigest()
    if op in ("hydrate","flash"):
        composition(d,op=="hydrate")
    for package in PACKAGES[op]:
        try:
            record["packages"][package]=metadata.version(package)
        except metadata.PackageNotFoundError:
            record["packages"][package]=None
    def unavailable(reason):
        return dict(record,status="fallback-contract",reason=reason,result=None)
    if None in record["packages"].values():
        return unavailable("Missing optional packages. Check the package versions in this record.")
    try:
        if op in ("flash","hydrate"):
            value=thermodynamics(d,op=="hydrate")
        elif op in ("pipeline","wax"):
            value=profile(d,op=="wax")
        elif op=="segy":
            value=seismic(source)
        elif op=="las":
            value=log_qc(source,d)
        elif op=="grid":
            value=grid_qc(source)
        else:
            value=summary(source)
    except (ImportError,OSError) as error:
        if isinstance(error,ImportError) or "JVM" in type(error).__name__ or "dylib" in str(error):
            return unavailable("Optional native library could not load. Check Java and the installed runtime.")
        raise
    json.dumps(value,allow_nan=False)
    return dict(record,status="computed",result=value)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--trusted-dir",type=Path,help="Directory of operator-approved regular input files")
    parser.add_argument("--output",type=Path,help="Create an audit record. Existing files are never replaced.")
    args=parser.parse_args()
    try:
        raw=sys.stdin.buffer.read(65537)
        if len(raw)>65536:
            raise ValueError("Keep the request within 64 KiB.")
        request=json.loads(raw)
        out=json.dumps(run(request,args.trusted_dir),ensure_ascii=False,allow_nan=False,indent=2)
        if args.output:
            with args.output.open("x",encoding="utf-8") as dest:
                dest.write(out+"\n")
        else:
            print(out)
    except Exception as error:
        print(json.dumps({"status":"error","error":str(error)[:400],"result":None}),file=sys.stderr)
        return 1
    return 0


if __name__=="__main__":
    raise SystemExit(main())
