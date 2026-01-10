'use client'

import { useCallback, useEffect, useState, useRef, MouseEvent } from 'react'
import { Loader } from '@googlemaps/js-api-loader';
import { useDropzone } from 'react-dropzone'
import prisma from "@/lib/prisma";
import { Building } from '@prisma/client';
import DebouncedInput from '@/app/components/DebounceInput';

export const getStaticProps = async () => {
  const buildings = await prisma.building.findMany({
    where: { publish: true },
  });

  return {
    props: { buildings },
    revalidate: 10,
  };
};

export default function Page({ buildings }: { buildings: Building[] }) {
  const mapPreviewRef = useRef<HTMLDivElement>(null);

  const [uploadingImage, setUploadingImage] = useState<boolean>(false)
  const [buildingAddress, setBuildingAddress] = useState<string>("");
  const [buildingAltName, setBuildingAltName] = useState<string>("");
  const [buildingImageUrl, setBuildingImageUrl] = useState<string>("");
  const [buildingLat, setBuildingLat] = useState<string>("");
  const [buildingLng, setBuildingLng] = useState<string>("");
  const [addressAlreadyInUse, setAddressAlreadyInUse] = useState<boolean>(false);


  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    const formData = new FormData();
    formData.append("image", file);
    formData.append("filename", file.name);
    setUploadingImage(true);

    const response = await fetch("/api/s3/upload", {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      throw new Error("Upload failed");
    }

    const data = await response.json();
    console.log("Upload success:", data);

    setBuildingImageUrl(data.location || "");
    setUploadingImage(false);
  }, [])
  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop })

  const searchLatAndLngByStreet = (street: string) => {
    const geocoder = new google.maps.Geocoder();
    geocoder.geocode({ 'address': street }, (res, status) => {
      console.log(res, status)
      if (status == google.maps.GeocoderStatus.OK && res) {
        setBuildingLat(JSON.stringify(res[0].geometry.location.lat()));
        setBuildingLng(JSON.stringify(res[0].geometry.location.lng()));
      }
    });

    // Warn user if address is already in use
    buildings.some(building => building.address === street) ? setAddressAlreadyInUse(true) : setAddressAlreadyInUse(false);
  }

  const createBuilding = async (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    try {
      const body = { address: buildingAddress, altName: buildingAltName, image: buildingImageUrl, lat: Number(buildingLat), lng: Number(buildingLng), publish: true };
      await fetch("/api/building/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch (error) {
      console.error(error);
    } finally {
      setBuildingAddress("");
      setBuildingAltName("");
      setBuildingImageUrl("");
      setBuildingLat("");
      setBuildingLng("");
    }
  };

  useEffect(() => {
    const getGeo = async () => {
      const loader = new Loader({
        apiKey: process.env.NEXT_PUBLIC_MAPS_API_KEY as string,
        version: 'quartely',
      });

      // Load the geocode library
      await loader.importLibrary('geocoding') as google.maps.GeocodingLibrary;
      // Load the map library
      await loader.importLibrary('maps');
      // Load the marker library
      await loader.importLibrary('marker') as google.maps.MarkerLibrary;
    };
    getGeo(), []
  });

  const loadPreviewMap = async () => {
    const locationInMap = { lat: Number(buildingLat), lng: Number(buildingLng) };
    const loader = new Loader({
      apiKey: process.env.NEXT_PUBLIC_MAPS_API_KEY as string,
      version: 'quartely',
    });

    const { Map } = await loader.importLibrary('maps');
    const { AdvancedMarkerElement } = await loader.importLibrary("marker");
    const map = new Map(mapPreviewRef.current as HTMLDivElement, {
      center: locationInMap,
      zoom: 16,
      mapId: 'jc-interactive-map',
    });
    const tearDrop = document.createElement("div");
    tearDrop.innerHTML = `<div className="flex w-12 h-12">
      <div class="marker"></div>
      <span class="beacon"></span>
    </div>`;

    return new AdvancedMarkerElement({
      map,
      position: locationInMap,
      content: tearDrop,
    });
  };

  return (
    <main>
      <div className="flex flex-col items-center justify-center min-h-screen py-2">
        <input onChange={(e) => searchLatAndLngByStreet(e.target.value)} />
        <h1 className="font-semibold text-lg mb-10">Upload a new building</h1>
        <div {...getRootProps()} className="flex w-96 min-h-24 border-2 p-2 border-gray-300 border-dashed rounded-lg items-center justify-center">
          {uploadingImage && (<div className="px-3 py-1 text-xs font-medium leading-none text-center text-blue-800 bg-blue-200 rounded-full animate-pulse dark:bg-blue-900 dark:text-blue-200">loading...</div>)}
          {!uploadingImage && (
            <div className="p-2"> <input {...getInputProps()} />
              {
                isDragActive ?
                  <p>Drop the files here ...</p> :
                  <p>Drop or click to select files</p>
              }</div>
          )}
          <div>{buildingImageUrl && <img src={buildingImageUrl} alt="building" className="w-32" />}</div>
        </div>
        <form className="flex flex-col space-y-4 mt-6 w-96">
          <div className="flex gap-2">
            <label htmlFor="building-address">Address</label>
            <DebouncedInput
              id="building-address"
              type="text"
              value={buildingAddress}
              onChange={(value) => {
                setBuildingAddress(value);
                searchLatAndLngByStreet(value);
                loadPreviewMap();
              }}
              placeholder="building address"
              required
            />
          </div>
          {addressAlreadyInUse && <p className="text-red-500">Address already in use</p>}
          <div className="flex gap-2">
            <label htmlFor="building-altName">Alternative Name</label>
            <input
              className="flex-1 border border-gray-300 p-1 rounded"
              id="building-altName"
              type="text"
              value={buildingAltName}
              onChange={(e) => setBuildingAltName(e.target.value)}
              placeholder="building altName"
              required
            />
          </div>
          <div className="flex gap-4 w-full">
            <button type="submit" onClick={(e) => createBuilding(e)} disabled={uploadingImage} className="w-full text-white bg-blue-700 hover:bg-blue-800 focus:ring-4 focus:ring-blue-300 font-medium rounded-lg text-sm px-5 py-2.5 mb-2 dark:bg-blue-600 dark:hover:bg-blue-700 focus:outline-none dark:focus:ring-blue-800">Submit</button>
          </div>
        </form>
        <div className="w-full h-96 mt-6" ref={mapPreviewRef} />
      </div>
    </main>
  )
}