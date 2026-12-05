"use client";

import { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import Navbar from "@/app/components/Navbar";
import StepProgress from "@/app/components/StepProgress";
import PostAdForm from "@/app/components/PostAdForm";
import FormSidebar from "@/app/components/FormSidebar";
import Footer from "@/app/components/Footer";

export default function FormContent() {
  // Shared form state
  const [adTitleState, setAdTitleState] = useState("");
  const [adDescriptionState, setAdDescriptionState] = useState("");
  const [cities, setCities] = useState([]);
  const [cityDetails, setCityDetails] = useState([]); // { name, population, adDailyRates }[]
  const [uploadedImages, setUploadedImages] = useState([]);
  const [primaryContact, setPrimaryContact] = useState("");
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedDates, setSelectedDates] = useState([]);
  const [mobilePrice, setMobilePrice] = useState("");
  const [monthlyRent, setMonthlyRent] = useState("");
  const [propertyTypeRent, setPropertyTypeRent] = useState("");
  const [isReviewStarted, setIsReviewStarted] = useState(false);
  const [isCategoryDetailsComplete, setIsCategoryDetailsComplete] = useState(false);
  const [categoryDetailsData, setCategoryDetailsData] = useState(null);
  const [detectedLatitude, setDetectedLatitude] = useState(null);
  const [detectedLongitude, setDetectedLongitude] = useState(null);

  const searchParams = useSearchParams();
  const cat = searchParams.get("cat");
  const sub = searchParams.get("sub");
  const [templateId, setTemplateId] = useState(() => {
    const templateParam = searchParams.get("template");
    const parsed = Number(templateParam);
    return Number.isFinite(parsed) ? parsed : null;
  });
  const initialCategoryAd = useMemo(
    () => (cat || sub ? { category: cat, subCategory: sub } : null),
    [cat, sub],
  );

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setDetectedLatitude(position.coords.latitude);
        setDetectedLongitude(position.coords.longitude);
      },
      () => {
        setDetectedLatitude(null);
        setDetectedLongitude(null);
      },
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 60000 }
    );
  }, []);

  // Step completion logic
  const isBasicInfoComplete =
    adTitleState.trim() &&
    adDescriptionState.trim() &&
    primaryContact.trim();

  const isSchedulingComplete = selectedDates.length > 0;
  const isReviewComplete = isReviewStarted;

  const handleCategoryDetailsChange = (data) => {
    if (data === false) {
      setIsCategoryDetailsComplete(false);
      setCategoryDetailsData(null);
    } else {
      setIsCategoryDetailsComplete(true);
      setCategoryDetailsData(typeof data === "object" ? data : null);
    }
  };

  const currentStep = !isBasicInfoComplete
    ? 1
    : !isCategoryDetailsComplete
      ? 2
      : !isSchedulingComplete
        ? 3
        : 4;

  return (
    <div className="relative min-h-screen flex flex-col bg-transparent overflow-x-hidden">

      {/* Navbar */}
      <Navbar />

      {/* Main Content */}
      <div className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-6 sm:py-12">

        {/* Step Progress */}
        <StepProgress
          isBasicInfoComplete={isBasicInfoComplete}
          isCategoryDetailsComplete={isCategoryDetailsComplete}
          isSchedulingComplete={isSchedulingComplete}
          isReviewComplete={isReviewComplete}
          currentStep={currentStep}
        />

        {/* Form Layout */}
        <div className="mt-5 grid grid-cols-1 gap-5 sm:mt-12 lg:grid-cols-3 lg:gap-10">

          <div className="lg:col-span-2">
            <PostAdForm
              adTitleState={adTitleState}
              setAdTitleState={setAdTitleState}
              adDescriptionState={adDescriptionState}
              setAdDescriptionState={setAdDescriptionState}
              cities={cities}
              setCities={setCities}
              setCityDetails={setCityDetails}
              uploadedImages={uploadedImages}
              setUploadedImages={setUploadedImages}
              primaryContact={primaryContact}
              setPrimaryContact={setPrimaryContact}
              selectedCategory={selectedCategory}
              setSelectedCategory={setSelectedCategory}
              selectedDates={selectedDates}
              setSelectedDates={setSelectedDates}
              mobilePrice={mobilePrice}
              setMobilePrice={setMobilePrice}
              monthlyRent={monthlyRent}
              setMonthlyRent={setMonthlyRent}
              propertyTypeRent={propertyTypeRent}
              setPropertyTypeRent={setPropertyTypeRent}
              onCategoryDetailsChange={handleCategoryDetailsChange}
              templateId={templateId}
              setTemplateId={setTemplateId}
              initialAd={initialCategoryAd}
            />
          </div>

          {/* RIGHT SIDEBAR */}
          <div className="lg:col-span-1">
            <FormSidebar
              adTitleState={adTitleState}
              adDescriptionState={adDescriptionState}
              cities={cities}
              cityDetails={cityDetails}
              uploadedImages={uploadedImages}
              primaryContact={primaryContact}
              selectedCategory={selectedCategory}
              mobilePrice={mobilePrice}
              monthlyRent={monthlyRent}
              propertyTypeRent={propertyTypeRent}
              categoryDetails={categoryDetailsData}
              isReviewStarted={isReviewStarted}
              setIsReviewStarted={setIsReviewStarted}
              templateId={templateId}
              selectedDates={selectedDates}
              detectedLatitude={detectedLatitude}
              detectedLongitude={detectedLongitude}
            />
          </div>

        </div>

      </div>

      {/* Footer */}
      <Footer />
    </div>
  );
}
