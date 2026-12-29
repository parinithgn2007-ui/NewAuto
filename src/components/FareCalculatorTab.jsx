import React, { useMemo, useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Calculator,
  MapPin,
  Navigation,
  Moon,
  Sun,
  Receipt,
  Printer,
  CheckCircle2,
  RotateCcw,
  ShieldCheck,
  Info,
} from 'lucide-react';
import { AUTO_STANDS } from '../data/mockData';
import {
  calculatePrepaidFare,
  formatCurrency,
  formatDateTime,
} from '../utils/formatters';

export default function FareCalculatorTab({
  initialStandId,
  onReceiptGenerated,
}) {
  const [standId, setStandId] = useState(initialStandId || AUTO_STANDS[0].id);
  const [destination, setDestination] = useState('McGann Hospital');
  const [distanceKm, setDistanceKm] = useState(3.5);
  const [isNight, setIsNight] = useState(false);
  const [receipt, setReceipt] = useState(null);

  useEffect(() => {
    if (initialStandId && AUTO_STANDS.some((s) => s.id === initialStandId)) {
      setStandId(initialStandId);
      const st = AUTO_STANDS.find((s) => s.id === initialStandId);
      if (st?.sampleDestinations?.[0]) {
        setDestination(st.sampleDestinations[0].label);
        setDistanceKm(st.sampleDestinations[0].km);
      }
      setReceipt(null);
    }
  }, [initialStandId]);

  const selectedStand = useMemo(
    () => AUTO_STANDS.find((s) => s.id === standId) || AUTO_STANDS[0],
    [standId]
  );

  const fare = useMemo(
    () => calculatePrepaidFare(selectedStand, distanceKm, isNight),
    [selectedStand, distanceKm, isNight]
  );

  const handleStandChange = (newId) => {
    setStandId(newId);
    const nextStand = AUTO_STANDS.find((s) => s.id === newId);
    if (nextStand?.sampleDestinations?.[0]) {
      setDestination(nextStand.sampleDestinations[0].label);
      setDistanceKm(nextStand.sampleDestinations[0].km);
    }
    setReceipt(null);
  };

  const handleQuickDestination = (sample) => {
    setDestination(sample.label);
    setDistanceKm(sample.km);
  };

  const handleGenerateReceipt = (e) => {
    e.preventDefault();
    const cleanDest = destination.trim() || 'City Limit Destination';
    const receiptNo = `SMG-RCP-${Math.floor(100000 + Math.random() * 900000)}`;
    const issuedAt = new Date().toISOString();

    const nextReceipt = {
      receiptNo,
      issuedAt,
      stand: selectedStand,
      destination: cleanDest,
      isNight,
      ...fare,
      qrPayload: JSON.stringify({
        type: 'SMG-PREPAID-RECEIPT',
        receiptNo,
        booth: selectedStand.boothCode,
        from: selectedStand.name,
        to: cleanDest,
        km: fare.km,
        night: isNight,
        multiplier: isNight ? 1.30 : 1,
        totalINR: fare.total,
        issuedAt,
      }),
    };

    setReceipt(nextReceipt);
    if (onReceiptGenerated) onReceiptGenerated(nextReceipt);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="print-container space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-autoamber-600">
            RTO KA-14 Approved Prepaid Tariff
          </p>
          <h2 className="text-xl sm:text-2xl font-bold text-navy-800 tracking-tight mt-0.5">
            Prepaid Fare Calculator &amp; Digital Receipt
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Calculate official point-to-point fares from any Shivamogga booth and generate a printable trip slip.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-xl bg-autoamber-50 px-3.5 py-2 text-xs font-semibold text-autoamber-800 ring-1 ring-autoamber-200 self-start sm:self-auto">
          <Moon className="w-3.5 h-3.5 text-autoamber-600" />
          <span>Night tariff: +30% (1.30×) • 10:00 PM – 6:00 AM</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Calculator Form */}
        <form
          onSubmit={handleGenerateReceipt}
          className="no-print lg:col-span-6 bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-card space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-navy-800 flex items-center gap-2">
              <Calculator className="w-4 h-4 text-autoamber-500" />
              Trip Details
            </h3>
            <span className="font-mono text-[11px] font-semibold text-navy-700 bg-navy-50 px-2 py-0.5 rounded">
              {selectedStand.boothCode}
            </span>
          </div>

          {/* Stand Selector */}
          <div>
            <label
              htmlFor="fare-stand"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
            >
              Boarding Prepaid Stand
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-navy-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="fare-stand"
                value={standId}
                onChange={(e) => handleStandChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-2.5 text-sm font-medium text-navy-900 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
              >
                {AUTO_STANDS.map((stand) => (
                  <option key={stand.id} value={stand.id}>
                    {stand.name} ({stand.boothCode}) — Base ₹{stand.baseFare}
                  </option>
                ))}
              </select>
            </div>
            <p className="kannada-text text-xs text-slate-500 mt-1">
              {selectedStand.kannadaName} • {selectedStand.landmark}
            </p>
          </div>

          {/* Destination Input */}
          <div>
            <label
              htmlFor="fare-destination"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
            >
              Drop-off Destination
            </label>
            <div className="relative">
              <Navigation className="w-4 h-4 text-autoamber-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="fare-destination"
                type="text"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="e.g., Vinoba Nagar, Durgigudi, Sahyadri College"
                required
                className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-2.5 text-sm font-medium text-navy-900 placeholder:text-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
              />
            </div>

            {/* Popular Shivamogga Routes */}
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {selectedStand.sampleDestinations.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => handleQuickDestination(sample)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors border ${
                    destination === sample.label && Number(distanceKm) === sample.km
                      ? 'bg-navy-800 text-white border-navy-800'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-autoamber-50 hover:border-autoamber-300'
                  }`}
                >
                  {sample.label} ({sample.km} km)
                </button>
              ))}
            </div>
          </div>

          {/* Distance Slider */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
            <div className="flex items-center justify-between mb-2">
              <label
                htmlFor="fare-distance"
                className="text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Estimated Distance
              </label>
              <span className="inline-flex items-baseline gap-1 rounded-lg bg-navy-800 px-2.5 py-1 text-white">
                <span className="text-base font-bold tabular-nums">
                  {Number(distanceKm).toFixed(1)}
                </span>
                <span className="text-[11px] text-autoamber-300 font-semibold">km</span>
              </span>
            </div>
            <input
              id="fare-distance"
              type="range"
              min="1"
              max="25"
              step="0.5"
              value={distanceKm}
              onChange={(e) => setDistanceKm(Number(e.target.value))}
              className="civic-slider w-full"
            />
            <div className="flex justify-between text-[11px] font-medium text-slate-400 mt-1.5 tabular-nums">
              <span>1 km</span>
              <span>5 km</span>
              <span>10 km</span>
              <span>15 km</span>
              <span>20 km</span>
              <span>25 km</span>
            </div>
          </div>

          {/* Night Hours Surcharge Toggle */}
          <div
            className={`flex items-center justify-between gap-4 rounded-xl border p-4 transition-colors ${
              isNight
                ? 'bg-navy-800 border-navy-900 text-white'
                : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`p-2 rounded-lg ${
                  isNight ? 'bg-autoamber-500/20 text-autoamber-300' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {isNight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </div>
              <div>
                <p className="text-sm font-semibold">
                  Night Hours Surcharge (10:00 PM – 6:00 AM)
                </p>
                <p
                  className={`text-xs mt-0.5 ${
                    isNight ? 'text-navy-200' : 'text-slate-500'
                  }`}
                >
                  Applies +30% (1.30× base distance fare) multiplier for night trips
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={isNight}
              aria-label="Night Hours Surcharge (10:00 PM – 6:00 AM)"
              onClick={() => setIsNight((prev) => !prev)}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                isNight ? 'bg-autoamber-500' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  isNight ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Live Fare Summary Bar */}
          <div className="rounded-xl border border-navy-100 bg-navy-50/70 p-4 space-y-2">
            <div className="flex justify-between text-xs text-slate-600">
              <span>
                Base Distance Fare{' '}
                <span className="text-slate-400">
                  (₹{fare.baseFare} first {fare.baseKm} km + {fare.extraKm} km × ₹{fare.perKmRate})
                </span>
              </span>
              <span className="font-semibold text-navy-900 tabular-nums shrink-0 ml-2">
                {formatCurrency(fare.baseDistanceFare)}
              </span>
            </div>
            {isNight && (
              <div className="flex justify-between text-xs text-autoamber-700 font-semibold">
                <span>Night Surcharge (+30%)</span>
                <span className="tabular-nums">
                  +{formatCurrency(fare.nightSurcharge)}
                </span>
              </div>
            )}
            <div className="border-t border-navy-200/70 pt-2 flex items-baseline justify-between">
              <span className="text-sm font-bold text-navy-800">Total Prepaid Fare</span>
              <span className="text-2xl font-extrabold text-navy-800 tabular-nums">
                {formatCurrency(fare.total)}
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="submit"
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-navy-800 px-5 py-3 text-sm font-semibold text-white hover:bg-navy-700 transition-colors shadow-sm"
            >
              <Receipt className="w-4 h-4 text-autoamber-400" />
              <span>Generate Digital Trip Receipt</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setStandId(AUTO_STANDS[0].id);
                setDestination('McGann Hospital');
                setDistanceKm(3.5);
                setIsNight(false);
                setReceipt(null);
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-200 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Clear</span>
            </button>
          </div>
        </form>

        {/* Right Panel: Digital Trip Receipt Preview */}
        <div className="lg:col-span-6">
          {receipt ? (
            <div className="space-y-3">
              {/* Printable Official Receipt */}
              <div className="print-receipt bg-white rounded-xl border-2 border-navy-800 shadow-card overflow-hidden">
                {/* Receipt Header */}
                <div className="bg-navy-800 text-white px-5 sm:px-6 py-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-autoamber-400" />
                      <span className="text-[11px] font-bold uppercase tracking-widest text-autoamber-300">
                        Official Prepaid Auto Receipt
                      </span>
                    </div>
                    <h3 className="text-lg font-extrabold tracking-tight mt-1">
                      Shivamogga Traffic Police • PS-05
                    </h3>
                    <p className="kannada-text text-xs text-navy-200 mt-0.5">
                      ಶಿವಮೊಗ್ಗ ಪ್ರೀಪೇಯ್ಡ್ ಆಟೋ ಡಿಜಿಟಲ್ ರಸೀದಿ
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="block text-[10px] uppercase tracking-wider text-navy-200">
                      Receipt No.
                    </span>
                    <span className="font-mono text-sm font-bold text-autoamber-300">
                      {receipt.receiptNo}
                    </span>
                  </div>
                </div>

                {/* Amber stripe */}
                <div className="h-1.5 bg-autoamber-500" />

                {/* Receipt Body */}
                <div className="p-5 sm:p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row justify-between gap-4 pb-4 border-b border-dashed border-slate-300">
                    <div className="space-y-3 flex-1">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          From Prepaid Booth
                        </p>
                        <p className="text-sm font-bold text-navy-800">
                          {receipt.stand.name}{' '}
                          <span className="font-mono text-xs font-medium text-slate-500">
                            ({receipt.stand.boothCode})
                          </span>
                        </p>
                        <p className="kannada-text text-xs text-slate-500">
                          {receipt.stand.kannadaName}
                        </p>
                      </div>

                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          To Destination
                        </p>
                        <p className="text-sm font-bold text-navy-800">
                          {receipt.destination}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-bold">
                            Distance
                          </span>
                          <span className="font-semibold text-navy-800 tabular-nums">
                            {receipt.km.toFixed(1)} km
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-bold">
                            Tariff Slot
                          </span>
                          <span className="font-semibold text-navy-800">
                            {receipt.isNight ? 'Night (1.30×)' : 'Day Standard'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-bold">
                            Issued At
                          </span>
                          <span className="font-semibold text-navy-800">
                            {formatDateTime(receipt.issuedAt)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-3 self-start sm:self-center shrink-0">
                      <QRCodeSVG
                        value={receipt.qrPayload}
                        size={96}
                        level="M"
                        fgColor="#0f2b46"
                        bgColor="#f8fafc"
                      />
                      <span className="font-mono text-[9px] font-semibold text-slate-500 mt-1.5">
                        {receipt.receiptNo}
                      </span>
                    </div>
                  </div>

                  {/* Fare Breakdown */}
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between text-slate-700">
                      <span>
                        Base Distance Fare
                        <span className="block text-[11px] text-slate-400">
                          ₹{receipt.baseFare} (first {receipt.baseKm} km) + {receipt.extraKm} km × ₹{receipt.perKmRate}
                        </span>
                      </span>
                      <span className="font-semibold text-navy-900 tabular-nums">
                        {formatCurrency(receipt.baseDistanceFare)}
                      </span>
                    </div>
                    {receipt.isNight && (
                      <div className="flex justify-between text-autoamber-700 font-semibold">
                        <span>Night Surcharge (+30%)</span>
                        <span className="tabular-nums">
                          +{formatCurrency(receipt.nightSurcharge)}
                        </span>
                      </div>
                    )}

                    <div className="mt-3 pt-3 border-t-2 border-navy-800 flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-navy-700 block">
                          Total Prepaid Fare
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {receipt.isNight
                            ? 'Includes 1.25× night hours multiplier'
                            : 'Official RTO KA-14 tariff'}
                        </span>
                      </div>
                      <span className="text-3xl font-extrabold text-navy-800 tabular-nums">
                        {formatCurrency(receipt.total)}
                      </span>
                    </div>
                  </div>

                  {/* Passenger Notice */}
                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <p className="text-[11px] text-emerald-900 leading-relaxed">
                      Show this receipt to the assigned KA-14 auto driver at{' '}
                      <strong>{receipt.stand.name}</strong>. For overcharging or refusal complaints, call Traffic Helpline <strong>112</strong> or file a grievance under the Grievances tab.
                    </p>
                  </div>
                </div>
              </div>

              {/* Print / Save PDF button */}
              <div className="no-print flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={handlePrint}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-autoamber-500 px-5 py-3 text-sm font-bold text-navy-900 hover:bg-autoamber-400 transition-colors shadow-sm"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print / Save PDF</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="no-print bg-white rounded-xl border border-dashed border-slate-300 p-8 sm:p-10 text-center space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-50 text-navy-800 ring-1 ring-navy-100">
                <Receipt className="w-7 h-7" />
              </div>
              <div className="max-w-sm mx-auto">
                <h3 className="text-base font-bold text-navy-800">
                  Ready to Issue Prepaid Receipt
                </h3>
                <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">
                  Adjust the stand, destination, distance slider, and night-hours toggle, then click{' '}
                  <strong className="text-navy-800">“Generate Digital Trip Receipt”</strong> to preview a printable official pass with QR code.
                </p>
              </div>
              <div className="inline-flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200">
                <Info className="w-4 h-4 text-autoamber-600 shrink-0" />
                <span>Print layout formats cleanly onto A4 or PDF via browser print dialog.</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
