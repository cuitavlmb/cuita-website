"use client";

import { useState, useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useWebsiteContent } from "@/context/WebsiteContentContext";

export function Hero() {
  const { content } = useWebsiteContent();
  const [currentSlide, setCurrentSlide] = useState(0);
  const slidesRef = useRef(0);

  const slides = content.assets.photos
    .map((url, index) => ({
      url: url || "/images/hero-1.png",
      caption: content.heroCaptions[index] || content.branding.schoolName,
    }))
    .filter((slide) => slide.url);

  slidesRef.current = slides.length;

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % slidesRef.current);
    }, 4000);
    return () => clearInterval(timer);
  }, []);

  const nextSlide = () =>
    setCurrentSlide((prev) => (prev + 1) % slides.length);
  const prevSlide = () =>
    setCurrentSlide((prev) => (prev - 1 + slides.length) % slides.length);

  if (slides.length === 0) return null;

  return (
    <section id="home" className="py-6 md:py-10 bg-gray-100">
      <div className="max-w-7xl mx-auto px-6 sm:px-10 md:px-16 lg:px-24">
        <div className="relative h-[300px] sm:h-[380px] md:h-[460px] lg:h-[540px] overflow-hidden rounded-2xl shadow-2xl bg-blue-900">

          {/* Slides */}
          {slides.map((slide, index) => (
            <div
              key={index}
              className={`absolute inset-0 transition-opacity duration-1000 ${
                index === currentSlide ? "opacity-100" : "opacity-0"
              }`}
            >
              <img
                src={slide.url}
                alt={slide.caption}
                className="w-full h-full object-contain"
              />
              <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent px-6 py-8">
                <p className="text-white text-base sm:text-lg md:text-xl drop-shadow font-medium">
                  {slide.caption}
                </p>
              </div>
            </div>
          ))}

          {/* Slide counter */}
          <div className="absolute top-4 right-4 bg-black/50 text-white text-xs sm:text-sm px-3 py-1 rounded-full z-10">
            {currentSlide + 1} / {slides.length}
          </div>

          {/* Prev button — always visible */}
          <button
            onClick={prevSlide}
            className="absolute left-3 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white text-gray-800 p-2 sm:p-3 rounded-full z-10 transition-all shadow-lg"
            aria-label="Previous slide"
          >
            <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>

          {/* Next button — always visible */}
          <button
            onClick={nextSlide}
            className="absolute right-3 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white text-gray-800 p-2 sm:p-3 rounded-full z-10 transition-all shadow-lg"
            aria-label="Next slide"
          >
            <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>

          {/* Dot indicators */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 z-10">
            {slides.map((_, index) => (
              <button
                key={index}
                onClick={() => setCurrentSlide(index)}
                className={`h-2.5 rounded-full transition-all duration-300 ${
                  index === currentSlide
                    ? "bg-white w-8"
                    : "bg-white/50 hover:bg-white/80 w-2.5"
                }`}
                aria-label={`Go to slide ${index + 1}`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
