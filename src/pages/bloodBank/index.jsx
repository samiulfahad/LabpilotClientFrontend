import { useEffect, useRef, useState } from "react";
import { Droplet, Plus, Search, Pencil, Trash2, Send } from "lucide-react";
import Modal from "../../components/modal";
import Popup from "../../components/popup";
import bloodBankService from "../../api/bloodBank";
import { useAuthStore } from "../../store/authStore";

const GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const COMPONENTS = {
  whole_blood: "Whole Blood",
  rbc: "Red Cells",
  platelet: "Platelet",
  plasma: "Plasma",
  cryo: "Cryo",
};
const TESTS = { hiv: "HIV", hbsag: "HBsAg", hcv: "HCV", syphilis: "Syphilis", malaria: "Malaria" };
const TABS = [
  ["available", "মজুদ"],
  ["released", "সরবরাহকৃত"],
  ["deleted", "মুছে ফেলা"],
];

const date = (ms) => new Date(ms).toLocaleDateString("en-GB", { timeZone: "Asia/Dhaka" });
const errorText = (err) =>
  err?.response?.status === 403
    ? "আপনার এই কাজের অনুমতি নেই।"
    : (err?.response?.data?.error ?? err?.response?.data?.message ?? "Something went wrong");
const isScreened = (bag) => Object.keys(TESTS).every((t) => bag.screening[t] === "negative");

const input =
  "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F6E5C]/30 focus:border-[#0F6E5C]";
const primary = "rounded-lg bg-[#0F6E5C] px-4 py-2 text-sm font-medium text-white disabled:opacity-50";

const Field = ({ label, children }) => (
  <label className="block text-xs font-medium text-gray-600 space-y-1">
    <span>{label}</span>
    {children}
  </label>
);
const Text = ({ label, value, onChange, ...props }) => (
  <Field label={label}>
    <input className={input} value={value} onChange={(e) => onChange(e.target.value)} {...props} />
  </Field>
);
const Select = ({ label, value, onChange, options }) => (
  <Field label={label}>
    <select className={input} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  </Field>
);

// [key, label, unit, male range, female range]
const CBC = [
  ["rbc", "RBC", "10⁶/µL", [4.5, 5.9], [4.1, 5.1]],
  ["wbc", "WBC", "10³/µL", [4, 11]],
  ["platelet", "Platelet", "10³/µL", [150, 450]],
  ["hct", "HCT / PCV", "%", [41, 53], [36, 46]],
  ["mcv", "MCV", "fL", [80, 100]],
  ["mch", "MCH", "pg", [27, 33]],
  ["mchc", "MCHC", "g/dL", [32, 36]],
  ["neutrophil", "Neutrophil", "%", [40, 70]],
  ["lymphocyte", "Lymphocyte", "%", [20, 40]],
  ["monocyte", "Monocyte", "%", [2, 8]],
  ["eosinophil", "Eosinophil", "%", [1, 4]],
  ["basophil", "Basophil", "%", [0, 1]],
];
const DIFF = ["neutrophil", "lymphocyte", "monocyte", "eosinophil", "basophil"];

const strings = (list, saved) => Object.fromEntries(list.map(([k]) => [k, saved?.[k] ?? ""]));
const numbers = (obj) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, v === "" ? null : Number(v)]));

const healthDefaults = (bag) => ({ cbc: strings(CBC, bag?.cbc) });
const healthPayload = (form) => ({ cbc: numbers(form.cbc) });

const Radios = ({ label, name, value, options, onChange }) => (
  <fieldset className="flex flex-wrap items-center justify-between gap-2">
    <legend className="float-left text-sm text-gray-700">{label}</legend>
    <div className="ml-auto flex gap-1">
      {options.map(([v, text]) => (
        <label
          key={v}
          className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
            value !== v
              ? "border-gray-200"
              : v === "positive"
                ? "border-red-600 bg-red-50 text-red-700"
                : "border-[#0F6E5C] bg-[#0F6E5C]/10 text-[#0F6E5C]"
          }`}
        >
          <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} />
          {text}
        </label>
      ))}
    </div>
  </fieldset>
);

const HealthFields = ({ form, setForm }) => {
  const { gender, hemoglobin } = form.donor;
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const grid = (group, list) => (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {list.map(([key, label, unit, male, female = male]) => {
        const [lo, hi] =
          gender === "male"
            ? male
            : gender === "female"
              ? female
              : [Math.min(male[0], female[0]), Math.max(male[1], female[1])];
        const v = form[group][key];
        const off = v !== "" && (Number(v) < lo || Number(v) > hi);
        return (
          <label key={key} className="block space-y-1 text-xs font-medium text-gray-600">
            <span>
              {label} ({unit})
            </span>
            <input
              type="number"
              min="0"
              step="any"
              className={`${input} ${off ? "!border-amber-500 bg-amber-50" : ""}`}
              value={v}
              onChange={(e) => set(group, { ...form[group], [key]: e.target.value })}
            />
            <span className={`block font-normal ${off ? "text-amber-700" : "text-gray-400"}`}>
              {off ? "সীমার বাইরে: " : ""}
              {lo} থেকে {hi}
            </span>
          </label>
        );
      })}
    </div>
  );

  const total = DIFF.reduce((sum, k) => sum + Number(form.cbc[k] || 0), 0);
  const lowHb = hemoglobin !== "" && Number(hemoglobin) < (gender === "female" ? 12.5 : 13);

  return (
    <>
      {lowHb && <p className="text-xs text-amber-700">Hemoglobin রক্তদানের জন্য কম।</p>}
      <h3 className="text-sm font-semibold">Blood cell count (CBC)</h3>
      {grid("cbc", CBC)}
      {total > 0 && Math.round(total) !== 100 && (
        <p className="text-xs text-amber-700">Differential count-এর যোগফল {total}%, ১০০% হওয়া উচিত।</p>
      )}
    </>
  );
};

const newBag = () => ({
  donor: { name: "", phone: "", gender: "male", age: "", weight: "", hemoglobin: "", address: "" },
  bloodGroup: "A+",
  component: "whole_blood",
  volume: 450,
  screening: Object.fromEntries(Object.keys(TESTS).map((t) => [t, "pending"])),
  note: "",
  ...healthDefaults(),
});
const PATIENT_VITALS = [
  ["systolic", "BP systolic (mmHg)"],
  ["diastolic", "BP diastolic (mmHg)"],
  ["pulse", "Pulse (/min)"],
  ["temperature", "Temperature (°F)"],
  ["respiration", "Respiratory rate (/min)"],
  ["spo2", "SpO₂ (%)"],
];

const newRelease = () => ({
  patient: {
    name: "",
    phone: "",
    age: "",
    bloodGroup: "",
    vitals: Object.fromEntries(PATIENT_VITALS.map(([k]) => [k, ""])),
  },
  hospital: { name: "", ward: "", doctor: "" },
  crossMatched: false,
  note: "",
});

// mode: "collect" | "edit" | "release" | "delete"
const ActionForm = ({ mode, bag, onClose, onDone }) => {
  const [form, setForm] = useState(() => {
    if (mode === "release") return newRelease();
    if (mode !== "edit") return newBag();
    const { donor, bloodGroup, component, volume, screening, note } = bag;
    return {
      donor: { ...newBag().donor, ...donor, weight: donor.weight ?? "", hemoglobin: donor.hemoglobin ?? "" },
      bloodGroup,
      component,
      volume,
      screening,
      note: note ?? "",
      ...healthDefaults(bag),
    };
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const nest = (group, key) => (value) => setForm((f) => ({ ...f, [group]: { ...f[group], [key]: value } }));
  const num = (v) => (v === "" || v === null ? null : Number(v));

  const submit = async (e) => {
    e.preventDefault();
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      if (mode === "delete") await bloodBankService.remove(bag.bloodId);
      else if (mode === "release")
        await bloodBankService.release(bag.bloodId, {
          ...form,
          patient: { ...form.patient, vitals: numbers(form.patient.vitals) },
        });
      else {
        const { donor } = form;
        const data = {
          ...form,
          ...healthPayload(form),
          volume: Number(form.volume),
          donor: { ...donor, age: Number(donor.age), weight: num(donor.weight), hemoglobin: num(donor.hemoglobin) },
        };
        if (mode === "edit") await bloodBankService.update(bag.bloodId, data);
        else await bloodBankService.collect(data);
      }
      onDone();
    } catch (err) {
      setError(errorText(err));
      busyRef.current = false;
      setBusy(false);
    }
  };

  const title = {
    collect: "রক্ত সংগ্রহ",
    edit: `সম্পাদনা #${bag?.bloodId}`,
    release: `রক্ত সরবরাহ #${bag?.bloodId} (${bag?.bloodGroup})`,
    delete: `#${bag?.bloodId} মুছবেন?`,
  }[mode];
  const { donor, patient, hospital } = form;

  return (
    <form onSubmit={submit} className="flex max-h-[90vh] flex-col overflow-hidden rounded-[20px] bg-white">
      <h2 className="border-b border-gray-100 px-6 py-4 text-lg font-semibold text-[#1C1F1E]">{title}</h2>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        {(mode === "collect" || mode === "edit") && (
          <>
            <h3 className="text-sm font-semibold">রক্তদাতা</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Text label="নাম" value={donor.name} onChange={nest("donor", "name")} required />
              <Text label="ফোন" value={donor.phone} onChange={nest("donor", "phone")} pattern="01[0-9]{9}" required />
              <Select
                label="লিঙ্গ"
                value={donor.gender}
                onChange={nest("donor", "gender")}
                options={[
                  ["male", "Male"],
                  ["female", "Female"],
                  ["other", "Other"],
                ]}
              />
              <Text
                label="বয়স"
                type="number"
                min="18"
                max="65"
                value={donor.age}
                onChange={nest("donor", "age")}
                required
              />
              <Text
                label="ওজন (kg)"
                type="number"
                min="45"
                max="250"
                step="0.1"
                value={donor.weight}
                onChange={nest("donor", "weight")}
              />
              <Text
                label="Hemoglobin (g/dL)"
                type="number"
                min="5"
                max="25"
                step="0.1"
                value={donor.hemoglobin}
                onChange={nest("donor", "hemoglobin")}
              />
              <Text label="ঠিকানা" value={donor.address} onChange={nest("donor", "address")} />
            </div>
            <h3 className="text-sm font-semibold">ব্যাগ</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <Select
                label="গ্রুপ"
                value={form.bloodGroup}
                onChange={set("bloodGroup")}
                options={GROUPS.map((g) => [g, g])}
              />
              <Select
                label="উপাদান"
                value={form.component}
                onChange={set("component")}
                options={Object.entries(COMPONENTS)}
              />
              <Text
                label="পরিমাণ (ml)"
                type="number"
                min="50"
                max="600"
                value={form.volume}
                onChange={set("volume")}
                required
              />
            </div>
            <h3 className="text-sm font-semibold">স্ক্রিনিং</h3>
            <div className="space-y-2">
              {Object.entries(TESTS).map(([key, label]) => (
                <Radios
                  key={key}
                  name={`scr-${key}`}
                  label={label}
                  value={form.screening[key]}
                  onChange={nest("screening", key)}
                  options={[
                    ["pending", "Pending"],
                    ["negative", "Negative"],
                    ["positive", "Positive"],
                  ]}
                />
              ))}
            </div>
            <HealthFields form={form} setForm={setForm} />
          </>
        )}

        {mode === "release" && (
          <>
            <h3 className="text-sm font-semibold">রোগী</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Text label="নাম" value={patient.name} onChange={nest("patient", "name")} />
              <Text label="ফোন" value={patient.phone} onChange={nest("patient", "phone")} maxLength={15} />
              <Text label="বয়স" value={patient.age} onChange={nest("patient", "age")} />
              <Select
                label="রক্তের গ্রুপ"
                value={patient.bloodGroup}
                onChange={nest("patient", "bloodGroup")}
                options={[["", "অজানা"], ...GROUPS.map((g) => [g, g])]}
              />
            </div>
            <h3 className="text-sm font-semibold">রোগীর ভাইটাল (ঐচ্ছিক)</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {PATIENT_VITALS.map(([key, label]) => (
                <Text
                  key={key}
                  label={label}
                  type="number"
                  min="0"
                  step="any"
                  value={patient.vitals[key]}
                  onChange={(v) => nest("patient", "vitals")({ ...patient.vitals, [key]: v })}
                />
              ))}
            </div>
            <h3 className="text-sm font-semibold">হাসপাতাল (ঐচ্ছিক)</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <Text label="হাসপাতাল" value={hospital.name} onChange={nest("hospital", "name")} />
              <Text label="ওয়ার্ড/বেড" value={hospital.ward} onChange={nest("hospital", "ward")} />
              <Text label="ডাক্তার" value={hospital.doctor} onChange={nest("hospital", "doctor")} />
            </div>
            <Radios
              label="Cross-match"
              name="crossMatched"
              value={form.crossMatched ? "yes" : "no"}
              onChange={(v) => set("crossMatched")(v === "yes")}
              options={[
                ["no", "হয়নি"],
                ["yes", "Compatible"],
              ]}
            />
          </>
        )}

        {mode === "delete" ? (
          <p className="text-sm text-gray-600">এটি মুছে ফেলা তালিকায় চলে যাবে।</p>
        ) : (
          <Text label="নোট" value={form.note} onChange={set("note")} maxLength={300} />
        )}
      </div>
      <div className="flex justify-end gap-3 border-t border-gray-100 px-6 py-3">
        <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-gray-600">
          বাতিল
        </button>
        <button disabled={busy} className={mode === "delete" ? `${primary} !bg-red-600` : primary}>
          {busy ? "অপেক্ষা করুন..." : mode === "delete" ? "মুছুন" : "সংরক্ষণ করুন"}
        </button>
      </div>
    </form>
  );
};

const BloodBank = () => {
  const user = useAuthStore((s) => s.user);
  const [tab, setTab] = useState("available");
  const [group, setGroup] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [stock, setStock] = useState({});
  const [loading, setLoading] = useState(true);
  const [popup, setPopup] = useState(null);
  const [action, setAction] = useState(null);
  const [version, setVersion] = useState(0);
  const requestId = useRef(0);

  const allowed = user?.role === "admin" || user?.permissions?.manageBloodBank === true;

  const load = async (after) => {
    const id = ++requestId.current;
    setLoading(true);
    try {
      const params = {
        ...(tab === "deleted" ? { deleted: true } : { status: tab }),
        ...(group && { bloodGroup: group }),
        ...(query && { q: query }),
        ...(after && { cursor: after }),
      };
      const { data } = await bloodBankService.getAll(params);
      if (id !== requestId.current) return; // stale response
      setItems((prev) => (after ? [...prev, ...data.items] : data.items));
      setCursor(data.nextCursor);
    } catch (err) {
      if (id === requestId.current) setPopup(errorText(err));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (!allowed) return;
    setItems([]);
    setCursor(null);
    load();
  }, [tab, group, query, version, allowed]);

  useEffect(() => {
    if (!allowed) return;
    bloodBankService
      .getStock()
      .then(({ data }) => setStock(data.stock))
      .catch((err) => setPopup(errorText(err)));
  }, [version, allowed]);

  if (!allowed)
    return <Popup type="denied" message="ব্লাড ব্যাংক ব্যবহারের অনুমতি আপনার নেই।" onClose={() => history.back()} />;

  const done = () => {
    setAction(null);
    setVersion((v) => v + 1);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4 font-noto text-[#1C1F1E]">
      {popup && <Popup type="error" message={popup} onClose={() => setPopup(null)} />}

      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <Droplet className="h-6 w-6 text-red-600" /> ব্লাড ব্যাংক
        </h1>
        <button onClick={() => setAction({ mode: "collect" })} className={`${primary} flex items-center gap-1`}>
          <Plus className="h-4 w-4" /> রক্ত সংগ্রহ
        </button>
      </div>

      <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
        {GROUPS.map((g) => (
          <button
            key={g}
            onClick={() => setGroup(group === g ? "" : g)}
            aria-pressed={group === g}
            className={`rounded-xl border p-2 text-center ${group === g ? "border-red-600 bg-red-50" : "border-gray-200 bg-white"}`}
          >
            <div className="text-lg font-bold text-red-700">{g}</div>
            <div className="font-mono text-sm">{stock[g] ?? 0}</div>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`rounded-lg px-3 py-1.5 text-sm ${tab === key ? "bg-[#0F6E5C] text-white" : "bg-gray-100"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(search.trim());
          }}
        >
          <input
            className={input}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ID, ফোন বা নাম"
          />
          <button aria-label="Search" className={primary}>
            <Search className="h-4 w-4" />
          </button>
        </form>
      </div>

      <ul className="divide-y divide-gray-100 rounded-[20px] border border-gray-200 bg-white">
        {items.map((bag) => {
          const expired = bag.status === "available" && bag.bagExpiresAt <= Date.now();
          return (
            <li key={bag._id} className="flex flex-wrap items-center gap-4 px-4 py-3">
              <span className="w-12 text-xl font-bold text-red-700">{bag.bloodGroup}</span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  <span className="font-mono">#{bag.bloodId}</span> {bag.donor.name}
                </p>
                <p className="text-xs text-gray-500">
                  {COMPONENTS[bag.component]}, {bag.volume} ml, {bag.donor.phone}. সংগ্রহ {date(bag.createdAt)}, মেয়াদ{" "}
                  {date(bag.bagExpiresAt)}
                </p>
                {bag.cbc?.platelet != null && (
                  <p className="text-xs text-gray-500">
                    Hb {bag.donor.hemoglobin ?? "-"}, WBC {bag.cbc.wbc ?? "-"}, Platelet {bag.cbc.platelet}
                  </p>
                )}
                {bag.release && (
                  <p className="text-xs text-[#1E4FA0]">
                    সরবরাহ {date(bag.release.at)} {bag.release.patient?.name} {bag.release.hospital?.name}
                  </p>
                )}
                {bag.release?.patient?.vitals?.pulse != null && (
                  <p className="text-xs text-gray-500">
                    BP {bag.release.patient.vitals.systolic ?? "-"}/{bag.release.patient.vitals.diastolic ?? "-"}, Pulse{" "}
                    {bag.release.patient.vitals.pulse}
                  </p>
                )}
                {bag.deletion.status && (
                  <p className="text-xs text-red-600">
                    মুছেছেন {bag.deletion.by.name}, {date(bag.deletion.at)}
                  </p>
                )}
              </div>
              {bag.status === "available" && (
                <span className={`text-xs ${expired || !isScreened(bag) ? "text-[#B7791F]" : "text-[#0F6E5C]"}`}>
                  {expired ? "মেয়াদোত্তীর্ণ" : isScreened(bag) ? "ব্যবহারযোগ্য" : "স্ক্রিনিং অনুমোদিত নয়"}
                </span>
              )}
              {!bag.deletion.status && (
                <div className="flex gap-1">
                  {bag.status === "available" && (
                    <>
                      <button
                        title="সরবরাহ"
                        disabled={expired || !isScreened(bag)}
                        onClick={() => setAction({ mode: "release", bag })}
                        className="rounded-lg p-2 text-[#1E4FA0] hover:bg-blue-50 disabled:opacity-30"
                      >
                        <Send className="h-4 w-4" />
                      </button>
                      <button
                        title="সম্পাদনা"
                        onClick={() => setAction({ mode: "edit", bag })}
                        className="rounded-lg p-2 hover:bg-gray-100"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    </>
                  )}
                  <button
                    title="মুছুন"
                    onClick={() => setAction({ mode: "delete", bag })}
                    className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </li>
          );
        })}
        {!items.length && (
          <li className="px-4 py-10 text-center text-sm text-gray-500">
            {loading ? "লোড হচ্ছে..." : "কোনো ব্যাগ নেই"}
          </li>
        )}
      </ul>

      {cursor && (
        <button disabled={loading} onClick={() => load(cursor)} className={`${primary} mx-auto block`}>
          আরও দেখুন
        </button>
      )}

      <Modal isOpen={!!action} onClose={() => setAction(null)} maxWidth="max-w-2xl">
        {action && <ActionForm {...action} onClose={() => setAction(null)} onDone={done} />}
      </Modal>
    </div>
  );
};

export default BloodBank;
