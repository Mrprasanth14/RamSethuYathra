import { db, auth } from "./firebase.js";

import {
    collection,
    getDocs,
    deleteDoc,
    updateDoc,
    getDoc,
    doc,
    query,
    orderBy,
    setDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.9.1/firebase-firestore.js";

import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/11.9.1/firebase-auth.js";




// ==========================================
// COLLECTION CONFIG
// ==========================================

const bookingSections = {

    packageBookings: "packageData",
    templeBookings: "templeData",
    wellBookings: "wellData",
    poojaBookings: "poojaData",
    roomBookings: "roomData",
    cabBookings: "cabData",
    groupBookings: "groupData"

};
// ==========================================
// 🔎 ADMIN BOOKING FILTERS
// ==========================================

let activeFilters = {
    search: "",
    status: "all",
    date: "",
    sort: "newest"
};

const allBookings = {};



// ==========================================
// CHECK ADMIN LOGIN
// ==========================================

onAuthStateChanged(auth, async (user) => {

    if (!user) {
        window.location.href = "admin-login.html";
        return;
    }

    try {

        // Refresh Firebase account
        await user.reload();

        const currentUser = auth.currentUser;

        if (!currentUser) {
            window.location.href = "admin-login.html";
            return;
        }

        // Refresh authentication token
        await currentUser.getIdToken(true);

        console.log("ADMIN AUTHENTICATION:", {
            uid: currentUser.uid,
            email: currentUser.email,
            projectId: db.app.options.projectId
        });

        
// Verify Firebase custom admin claim
const tokenResult = await currentUser.getIdTokenResult(true);

if (tokenResult.claims.admin !== true) {

    await signOut(auth);

    await Swal.fire({
        icon: "error",
        title: "Access Denied",
        text: "Only the authorized administrator can access this dashboard.",
        confirmButtonColor: "#ff7a00"
    });

    window.location.href = "admin-login.html";
    return;
}

console.log("Admin authentication successful.");
await loadPackagePrices();


        // LOAD ALL BOOKINGS
        loadPackageBookings();

        loadBookings("templeBookings", "templeData");

        loadBookings("wellBookings", "wellData");

        loadBookings("poojaBookings", "poojaData");

        loadBookings("roomBookings", "roomData");

        loadBookings("cabBookings", "cabData");
        loadBookings("groupBookings", "groupData");

        // LOAD REVIEWS
        loadReviews();

        // DASHBOARD STATISTICS
        loadDashboardStats();

    } catch (error) {

        console.error("Admin Authentication Error:", error);

        Swal.fire({
            icon: "error",
            title: "Authentication Failed",
            text: error.message,
            confirmButtonColor: "#ff7a00"
        });

    }

});



// ==========================================
// LOAD NORMAL BOOKINGS
// ==========================================

async function loadBookings(collectionName, divId) {

    const box =
        document.getElementById(divId);

    if (!box) return;


    box.innerHTML =
        `<div class="loading-msg">
            Loading bookings...
        </div>`;


    try {

        const snapshot =
            await getDocs(
                collection(db, collectionName)
            );
            
        if (snapshot.empty) {

            box.innerHTML =
                `<div class="empty-msg">
                    No bookings found
                </div>`;

            return;
        }


        box.innerHTML = "";


        snapshot.forEach((bookingDoc) => {

            const data =
                bookingDoc.data();

            const bookingId =
                bookingDoc.id;


            const status =
    String(data.status || "pending").toLowerCase();


            const statusClass =
                getStatusClass(status);


            box.innerHTML += `

                <div class="admin-card">

                    <div class="admin-card-header">

                        <div>

                            <span class="booking-type">
    ${escapeAdminHtml(data.service || collectionName)}
</span>

<h3>
    ${escapeAdminHtml(data.name || "Customer Booking")}
</h3>

                        </div>

                        <span class="${statusClass}">
                            ${escapeAdminHtml(String(status).toUpperCase())}
                        </span>

                    </div>


                    <hr>


                    <p>
                        <b>👤 Customer:</b>
                     ${escapeAdminHtml(data.name || data.customerName || "-")}
                    </p>


                    <p>
                        <b>📧 Email:</b>
                       ${escapeAdminHtml(data.customerEmail || data.email || "-")}
                    </p>


                    <p>
                        <b>📱 Mobile:</b>
                       ${escapeAdminHtml(data.mobile || data.customerMobile || "-")}
                    </p>


                    <p>
                        <b>👥 Persons:</b>
                        ${escapeAdminHtml(data.persons)}
                    </p>


                    <p>
                        <b>📅 Date:</b>
                        ${escapeAdminHtml(data.date)}
                    </p>


                    <p>
                        <b>⏰ Time:</b>
                        ${escapeAdminHtml(data.time)}
                    </p>
                     
                    

                    ${renderExtraDetails(
                        collectionName,
                        data
                    )}


                    <div class="booking-id">

                        <b>Booking ID:</b>

                        <span>
                            ${escapeAdminHtml(bookingId)}
                        </span>

                    </div>


                    <div class="package-actions">

                        <button
                            class="confirm-btn"
                            onclick="updateBookingStatus(
                                '${collectionName}',
                                '${bookingId}',
                                'confirmed'
                            )">

                            ✅ Confirm

                        </button>


                        <button
                            class="cancel-btn"
                            onclick="updateBookingStatus(
                                '${collectionName}',
                                '${bookingId}',
                                'cancelled'
                            )">

                            ❌ Cancel

                        </button>


                        <button
                            class="delete-btn"
                            onclick="deleteBooking(
                                '${collectionName}',
                                '${bookingId}'
                            )">

                            🗑️ Delete

                        </button>

                    </div>

                </div>

            `;

        });


    } catch (error) {

        console.error(
            `Error loading ${collectionName}:`,
            error
        );


        box.innerHTML =
            `<div class="empty-msg">

                Unable to load bookings.

                <br><br>

                ${escapeAdminHtml(error.message)}

            </div>`;
    }

}
// ==========================================
// CALCULATE ROOM BOOKING NIGHTS
// ==========================================

function calculateNights(checkin, checkout) {

    if (!checkin || !checkout) {
        return "-";
    }

    const start = new Date(checkin + "T00:00:00");
    const end = new Date(checkout + "T00:00:00");

    if (
        isNaN(start.getTime()) ||
        isNaN(end.getTime()) ||
        end <= start
    ) {
        return "-";
    }

    const difference =
        end.getTime() - start.getTime();

    return Math.round(
        difference / (1000 * 60 * 60 * 24)
    );

}

// ==========================================
// EXTRA BOOKING DETAILS
// ==========================================

function renderExtraDetails(
    collectionName,
    data
) {

    if (collectionName === "cabBookings") {

        return `

            <p>
                <b>🚖 Cab:</b>
                ${escapeAdminHtml(data.cab)} Seater
            </p>

            <p>
                <b>📍 Pickup:</b>
                ${escapeAdminHtml(data.pickup)}
            </p>

        `;

    }
    if (collectionName === "groupBookings") {

    return `
        <p>
            <b>👥 Booking Type:</b>
            Group Booking
        </p>

        <p>
            <b>📅 Check-in:</b>
            ${escapeAdminHtml(data.checkIn || "-")}
        </p>

        <p>
            <b>📅 Check-out:</b>
            ${escapeAdminHtml(data.checkOut || "-")}
        </p>
    `;
}


    if (collectionName === "roomBookings") {

        return `

            <p>
                <b>🏨 Room:</b>
                ${escapeAdminHtml(data.room)}
            </p>

            <p>
                <b>📅 Check-in:</b>
                ${escapeAdminHtml(data.checkin)}
            </p>

            <p>
                <b>📅 Check-out:</b>
                ${escapeAdminHtml(data.checkout)}
            </p>

            <p>
                <b>📝 Request:</b>
                ${escapeAdminHtml(data.request)}
            </p>

        `;

    }
    if (collectionName === "poojaBookings") {

    return `

        <p>
            <b>🛕 Service:</b>
            ${escapeAdminHtml(data.service)}
        </p>

        <p>
            <b>🙏 Pooja:</b>
            ${escapeAdminHtml(data.poojaType || "Not specified")}
        </p>

    `;

}


    if (
        collectionName === "templeBookings" ||
        collectionName === "wellBookings"
    ) {

        return `

            <p>
                <b>🛕 Service:</b>
                ${escapeAdminHtml(data.service || "-")}
            </p>

        `;

    }


    return "";

}


// ==========================================
// LOAD PACKAGE BOOKINGS
// ==========================================

async function loadPackageBookings() {

    const box =
        document.getElementById("packageData");

    if (!box) return;


    box.innerHTML =
        `<div class="loading-msg">
            Loading package bookings...
        </div>`;


    try {

        const snapshot =
            await getDocs(
                collection(db, "packageBookings")
            );


        if (snapshot.empty) {

            box.innerHTML =
                `<div class="empty-msg">
                    No package bookings found
                </div>`;

            return;
        }


        box.innerHTML = "";


        snapshot.forEach((bookingDoc) => {

            const data =
                bookingDoc.data();

            const bookingId =
                bookingDoc.id;


            const packageName =
                data.packageName ||
                data.package ||
                "Package";

            const checkin =
              data.checkInDate || data.checkin || "";

            const checkout =
             data.checkOutDate || data.checkout || "";

            const totalNights =
               Number(data.nights) || calculateNights(checkin, checkout);


            const totalPrice =
                Number(
                    data.totalPrice || 0
                );


            const status =
    String(data.status || "pending").toLowerCase();


            const statusClass =
                getStatusClass(status);


            box.innerHTML += `

                <div class="admin-card package-card">

                    <div class="admin-card-header">

                        <div>

                            <span class="booking-type">
                                PACKAGE BOOKING
                            </span>

                            <h3>
                                🧳 ${escapeAdminHtml(packageName)}
                            </h3>

                        </div>


                        <span class="${statusClass}">
                            ${escapeAdminHtml(String(status).toUpperCase())}
                        </span>

                    </div>


                    <hr>


                    <p>
                        <b>👤 Customer:</b>
                        ${escapeAdminHtml(data.customerName)}
                    </p>


                    <p>
                        <b>📧 Email:</b>
                        ${escapeAdminHtml(data.customerEmail)}
                    </p>


                   <p>
    <b>📱 Mobile:</b>
    ${escapeAdminHtml(data.customerMobile || data.mobile || "-")}
</p>


                    <p>
                        <b>👥 Persons:</b>
                        ${escapeAdminHtml(data.persons)}
                    </p>


                    <p>
                        <b>📅 Travel Date:</b>
                        ${escapeAdminHtml(data.travelDate)}
                    </p>
                   <p>
    <b>📅 Check-in:</b>
    ${escapeAdminHtml(checkin || "-")}
</p>

<p>
    <b>📅 Check-out:</b>
    ${escapeAdminHtml(checkout || "-")}
</p>

<p>
    <b>🌙 Total Nights:</b>
    ${totalNights > 0 ? totalNights + " Nights" : "-"}
</p>

                    <p>
                        <b>⏰ Pickup Time:</b>
                        ${escapeAdminHtml(data.pickupTime)}
                    </p>


                    <p>
                        <b>📍 Pickup Location:</b>
                       ${escapeAdminHtml(data.pickupLocation)}
                    </p>


                    <p>
                        <b>📝 Special Request:</b>
                        ${escapeAdminHtml(data.specialRequest)}
                    </p>


                    <div class="package-price">

                        Total Package:

                        <strong>
                            ₹${totalPrice.toLocaleString("en-IN")}
                        </strong>

                    </div>


                    <div class="booking-id">

                        <b>Booking ID:</b>

                        <span>
                            ${escapeAdminHtml(bookingId)}
                        </span>

                    </div>


                    <div class="package-actions">

                        <button
                            class="confirm-btn"
                            onclick="updateBookingStatus(
                                'packageBookings',
                                '${bookingId}',
                                'confirmed'
                            )">

                            ✅ Confirm

                        </button>


                        <button
                            class="cancel-btn"
                            onclick="updateBookingStatus(
                                'packageBookings',
                                '${bookingId}',
                                'cancelled'
                            )">

                            ❌ Cancel

                        </button>


                        <button
                            class="delete-btn"
                            onclick="deleteBooking(
                                'packageBookings',
                                '${bookingId}'
                            )">

                            🗑️ Delete

                        </button>

                    </div>

                </div>

            `;

        });


    } catch (error) {

        console.error(
            "Package loading error:",
            error
        );


        box.innerHTML =
            `<div class="empty-msg">
                Unable to load package bookings.
                <br><br>
                ${escapeAdminHtml(error.message)}
            </div>`;
    }

}


// ==========================================
// STATUS CLASS
// ==========================================

function getStatusClass(status) {

    if (status === "confirmed") {

        return "status-confirmed";

    }

    if (status === "cancelled") {

        return "status-cancelled";

    }

    return "status-pending";

}
// ==========================================
// WHATSAPP BOOKING CONFIRMATION
// ==========================================

function sendBookingConfirmationWhatsApp(
    data,
    bookingId,
    collectionName
) {

    // Get customer mobile number
    let mobile =
        data.customerMobile ||
        data.mobile ||
        "";

    mobile = String(mobile).trim();

    if (!mobile) {
        Swal.fire({
            icon: "warning",
            title: "WhatsApp Number Missing",
            text: "This customer does not have a mobile number.",
            confirmButtonColor: "#ff7a00"
        });

        return;
    }

    // Convert Indian number to international format
    mobile = mobile.replace(/\D/g, "");

    if (mobile.startsWith("0")) {
        mobile = mobile.substring(1);
    }

    if (mobile.length === 10) {
        mobile = "91" + mobile;
    }

    // Customer name
    const customerName =
        data.customerName ||
        data.name ||
        "Customer";

    // Booking details
    const packageName =
        data.packageName ||
        data.package ||
        data.service ||
        "Booking";

    const persons =
        data.persons ||
        "-";

    const travelDate =
        data.travelDate ||
        data.date ||
        data.checkin ||
        "-";

    const pickupTime =
        data.pickupTime ||
        data.time ||
        "-";

    const pickupLocation =
        data.pickupLocation ||
        data.pickup ||
        "-";

    const totalPrice =
        data.totalPrice
            ? `₹${Number(data.totalPrice).toLocaleString("en-IN")}`
            : "As discussed";

    // Confirmation message
    const message = `
🎉 *Congratulations! Your RamSethuYatra booking has been confirmed!*

Dear ${customerName},

🙏 Your booking has been successfully confirmed.

📦 *Booking:* ${packageName}
👥 *Persons:* ${persons}
📅 *Date:* ${travelDate}
⏰ *Time:* ${pickupTime}
📍 *Pickup:* ${pickupLocation}
💰 *Amount:* ${totalPrice}

🆔 *Booking ID:* ${bookingId}

Thank you for choosing *RamSethuYatra*.

🌴 We look forward to welcoming you to Rameswaram!

🙏 Have a wonderful journey!
`;

    // WhatsApp Click-to-Chat
    const whatsappURL =
        `https://wa.me/${mobile}?text=${encodeURIComponent(message)}`;

    // Open WhatsApp
    window.open(whatsappURL, "_blank");
}


// ==========================================
// UPDATE ANY BOOKING STATUS
// ==========================================

async function updateBookingStatus(
    collectionName,
    bookingId,
    newStatus
) {

    const action =
        newStatus === "confirmed"
            ? "confirm"
            : "cancel";


    const result =
        await Swal.fire({

            icon:
                newStatus === "confirmed"
                    ? "question"
                    : "warning",

            title:
                newStatus === "confirmed"
                    ? "Confirm Booking?"
                    : "Cancel Booking?",

            text:
                `Are you sure you want to ${action} this booking?`,

            showCancelButton: true,

            confirmButtonText:
                newStatus === "confirmed"
                    ? "Yes, Confirm"
                    : "Yes, Cancel",

            cancelButtonText:
                "Go Back",

            confirmButtonColor:
                newStatus === "confirmed"
                    ? "#198754"
                    : "#dc3545",

            cancelButtonColor:
                "#555",

            reverseButtons: true

        });


    if (!result.isConfirmed) {
        return;
    }


    try {

        // ==========================================
        // GET BOOKING DATA BEFORE UPDATE
        // ==========================================

        const bookingReference =
            doc(
                db,
                collectionName,
                bookingId
            );

        const bookingSnapshot =
            await getDoc(bookingReference);


        if (!bookingSnapshot.exists()) {

            throw new Error(
                "Booking not found."
            );

        }


        const bookingData =
            bookingSnapshot.data();


        // ==========================================
        // UPDATE FIRESTORE STATUS
        // ==========================================

        await updateDoc(
            bookingReference,
            {
                status: newStatus
            }
        );


        // ==========================================
        // WHATSAPP CONFIRMATION
        // ONLY WHEN CONFIRMED
        // ==========================================

        if (
            newStatus === "confirmed" &&
            bookingData.status !== "confirmed"
        ) {

            sendBookingConfirmationWhatsApp(
                bookingData,
                bookingId,
                collectionName
            );

        }


        // ==========================================
        // SUCCESS MESSAGE
        // ==========================================

        await Swal.fire({

            icon: "success",

            title:
                newStatus === "confirmed"
                    ? "Booking Confirmed! ✅"
                    : "Booking Cancelled ❌",

            text:
                newStatus === "confirmed"
                    ? "The booking has been confirmed and WhatsApp has been opened."
                    : "The booking has been cancelled.",

            confirmButtonColor:
                "#ff7a00",

            timer: 1800,

            timerProgressBar: true

        });


        // ==========================================
        // REFRESH CORRECT SECTION
        // ==========================================

        if (
            collectionName ===
            "packageBookings"
        ) {

            loadPackageBookings();

        } else {

            loadBookings(
                collectionName,
                bookingSections[
                    collectionName
                ]
            );

        }


    } catch (error) {

        console.error(
            "Status update error:",
            error
        );


        Swal.fire({

            icon: "error",

            title: "Update Failed",

            text: error.message,

            confirmButtonColor: "#d33"

        });

    }

}


// ==========================================
// DELETE BOOKING
// ==========================================

async function deleteBooking(
    collectionName,
    bookingId
) {

    const result =
        await Swal.fire({

            icon: "warning",

            title: "Delete Booking?",

            text:
                "This booking will be permanently removed from your records.",

            showCancelButton: true,

            confirmButtonText:
                "Yes, Delete",

            cancelButtonText:
                "Cancel",

            confirmButtonColor:
                "#d33",

            cancelButtonColor:
                "#555",

            reverseButtons: true

        });


    if (!result.isConfirmed) {
        return;
    }


    try {

        await deleteDoc(

            doc(
                db,
                collectionName,
                bookingId
            )

        );


        await Swal.fire({

            icon: "success",

            title:
                "Booking Deleted ✨",

            text:
                "The booking has been successfully removed.",

            confirmButtonText:
                "Done",

            confirmButtonColor:
                "#ff7a00",

            timer: 1800,

            timerProgressBar: true

        });


        if (
            collectionName ===
            "packageBookings"
        ) {

            loadPackageBookings();

        } else {

            loadBookings(
                collectionName,
                bookingSections[
                    collectionName
                ]
            );

        }


    } catch (error) {

        console.error(
            "Delete booking error:",
            error
        );


        Swal.fire({

            icon: "error",

            title: "Delete Failed",

            text:
                error.message,

            confirmButtonColor:
                "#d33"

        });

    }

}


// ==========================================
// LOGOUT
// ==========================================

async function logout() {

    try {

        await signOut(auth);

        window.location.href =
            "index.html";

    } catch (error) {

        console.error(
            "Logout error:",
            error
        );

    }

}
// ==========================================
// 📊 ADMIN DASHBOARD STATISTICS
// ==========================================

async function loadDashboardStats() {

    try {

        const bookingCollections = [
            "packageBookings",
            "templeBookings",
            "wellBookings",
            "poojaBookings",
            "roomBookings",
            "cabBookings",
            "groupBookings"
        ];

        let totalBookings = 0;
        let pendingBookings = 0;
        let confirmedBookings = 0;

        for (const collectionName of bookingCollections) {

            const snapshot = await getDocs(
                collection(db, collectionName)
            );

            snapshot.forEach((bookingDoc) => {

                totalBookings++;

                const data = bookingDoc.data();

                const status = String(
                    data.status || "pending"
                ).toLowerCase();

                if (status === "pending") {
                    pendingBookings++;
                }

                if (status === "confirmed") {
                    confirmedBookings++;
                }

            });
        }

        // Reviews count
        const reviewsSnapshot = await getDocs(
            collection(db, "reviews")
        );

        const totalReviews = reviewsSnapshot.size;

        // Display numbers
        const totalElement =
            document.getElementById("totalBookings");

        const pendingElement =
            document.getElementById("pendingBookings");

        const confirmedElement =
            document.getElementById("confirmedBookings");

        const reviewsElement =
            document.getElementById("totalReviews");

        if (totalElement) {
            totalElement.textContent = totalBookings;
        }

        if (pendingElement) {
            pendingElement.textContent = pendingBookings;
        }

        if (confirmedElement) {
            confirmedElement.textContent = confirmedBookings;
        }

        if (reviewsElement) {
            reviewsElement.textContent = totalReviews;
        }

        console.log("Dashboard statistics:", {
            totalBookings,
            pendingBookings,
            confirmedBookings,
            totalReviews
        });

    } catch (error) {

        console.error(
            "Dashboard Statistics Error:",
            error
        );

    }

}
// ==========================================
// ⭐ LOAD CUSTOMER REVIEWS
// ==========================================

async function loadReviews() {

    const reviewData =
        document.getElementById("reviewData");

    if (!reviewData) {
        console.error("reviewData element not found");
        return;
    }

    reviewData.innerHTML =
        "<p>Loading reviews...</p>";

    try {

        const reviewsSnapshot = await getDocs(
            query(
                collection(db, "reviews"),
                orderBy("createdAt", "desc")
            )
        );

        reviewData.innerHTML = "";

        if (reviewsSnapshot.empty) {

            reviewData.innerHTML = `
                <p class="review-note">
                    No customer reviews found.
                </p>
            `;

            return;
        }

        reviewsSnapshot.forEach((reviewDoc) => {

            const data = reviewDoc.data();

            const name = data.name || "Customer";
            const email = data.email || "";
            const service = data.service || "Service";
           const rating = Math.max(
    0,
    Math.min(5, Math.floor(Number(data.rating) || 0))
);
            const review = data.review || "";
            const approved = data.approved === true;

            const stars =
                "★".repeat(rating) +
                "☆".repeat(5 - rating);

            const card =
                document.createElement("div");

            card.className = "admin-card";

            card.innerHTML = `

                <div class="admin-card-header">

                    <div>
                        <span class="booking-type">
                            CUSTOMER REVIEW
                        </span>

                        <h3>
                            ${escapeAdminHtml(name)}
                        </h3>
                    </div>

                    <span class="${
                        approved
                            ? "status-confirmed"
                            : "status-pending"
                    }">
                        ${
                            approved
                                ? "APPROVED"
                                : "PENDING"
                        }
                    </span>

                </div>

                <hr>

                <p>
                    <b>📧 Email:</b>
                    ${escapeAdminHtml(email)}
                </p>

                <p>
                    <b>🛕 Service:</b>
                    ${escapeAdminHtml(service)}
                </p>

                <p class="review-stars">
                    ${stars}
                </p>

                <p>
                    <b>💬 Review:</b><br>
                    ${escapeAdminHtml(review)}
                </p>

                <div class="package-actions">

                    ${
                        approved
                            ? `
                                <button
                                    class="cancel-btn"
                                    onclick="
                                        setReviewApproval(
                                            '${reviewDoc.id}',
                                            false
                                        )
                                    "
                                >
                                    👁️ Hide
                                </button>
                            `
                            : `
                                <button
                                    class="confirm-btn"
                                    onclick="
                                        setReviewApproval(
                                            '${reviewDoc.id}',
                                            true
                                        )
                                    "
                                >
                                    ✅ Approve
                                </button>
                            `
                    }

                    <button
                        class="delete-btn"
                        onclick="
                            deleteReview(
                                '${reviewDoc.id}'
                            )
                        "
                    >
                        🗑️ Delete
                    </button>

                </div>
            `;

            reviewData.appendChild(card);

        });

    } catch (error) {

        console.error(
            "Load Reviews Error:",
            error
        );

        reviewData.innerHTML = `
            <div class="empty-msg">
                Unable to load reviews.
                <br><br>
                ${escapeAdminHtml(error.message)}
            </div>
        `;

    }

}

// ==========================================
// 🔒 ESCAPE REVIEW HTML
// ==========================================

function escapeAdminHtml(value) {

    const div = document.createElement("div");

    div.textContent = String(value ?? "-");

    return div.innerHTML;
}


// ==========================================
// ⭐ APPROVE / HIDE REVIEW
// ==========================================

async function setReviewApproval(
    reviewId,
    approved
) {

    try {

        await updateDoc(
            doc(db, "reviews", reviewId),
            {
                approved: approved
            }
        );

        await Swal.fire({

            icon: "success",

            title:
                approved
                    ? "Review Approved"
                    : "Review Hidden",

            text:
                approved
                    ? "The review is now visible on the website."
                    : "The review has been hidden.",

            confirmButtonColor: "#ff7a00",

            timer: 1800,

            timerProgressBar: true

        });

        loadReviews();

        loadDashboardStats();

    } catch (error) {

        console.error(
            "Review Approval Error:",
            error
        );

        Swal.fire(
            "Error",
            error.message,
            "error"
        );

    }
}


// ==========================================
// 🗑️ DELETE REVIEW
// ==========================================

async function deleteReview(reviewId) {

    const result = await Swal.fire({

        icon: "warning",

        title: "Delete Review?",

        text:
            "This review will be permanently deleted.",

        showCancelButton: true,

        confirmButtonText: "Yes, Delete",

        cancelButtonText: "Cancel",

        confirmButtonColor: "#d33",

        cancelButtonColor: "#555",

        reverseButtons: true

    });

    if (!result.isConfirmed) {
        return;
    }

    try {

        await deleteDoc(
            doc(db, "reviews", reviewId)
        );

        await Swal.fire({

            icon: "success",

            title: "Review Deleted",

            text:
                "The review has been successfully removed.",

            confirmButtonColor: "#ff7a00",

            timer: 1800,

            timerProgressBar: true

        });

        loadReviews();

        loadDashboardStats();

    } catch (error) {

        console.error(
            "Delete Review Error:",
            error
        );

        Swal.fire(
            "Error",
            error.message,
            "error"
        );

    }
}


// ==========================================
// HTML ACCESS
// ==========================================

window.updateBookingStatus =
    updateBookingStatus;

window.deleteBooking =
    deleteBooking;

window.logout =
    logout;

window.setReviewApproval =
    setReviewApproval;

window.deleteReview =
    deleteReview;

   // ==========================================
// 🔎 ADMIN BOOKING FILTER SYSTEM
// ==========================================
const filterSearch =
    document.getElementById("customerSearch");

const filterStatus =
    document.getElementById("statusFilter");

const filterDate =
    document.getElementById("dateFilter");

const filterSort =
    document.getElementById("sortFilter");

const clearFilters =
    document.getElementById("clearFilters");


// ==========================================
// FILTER EVENTS
// ==========================================

if (filterSearch) {

    filterSearch.addEventListener("input", () => {

        activeFilters.search =
            filterSearch.value.toLowerCase().trim();

        applyBookingFilters();

    });

}


if (filterStatus) {

    filterStatus.addEventListener("change", () => {

        activeFilters.status =
            filterStatus.value;

        applyBookingFilters();

    });

}


if (filterDate) {

    filterDate.addEventListener("change", () => {

        activeFilters.date =
            filterDate.value;

        applyBookingFilters();

    });

}


if (filterSort) {

    filterSort.addEventListener("change", () => {

        activeFilters.sort =
            filterSort.value;

        applyBookingFilters();

    });

}


if (clearFilters) {

    clearFilters.addEventListener("click", () => {

        activeFilters = {
            search: "",
            status: "all",
            date: "",
            sort: "newest"
        };

        if (filterSearch)
            filterSearch.value = "";

        if (filterStatus)
            filterStatus.value = "all";

        if (filterDate)
            filterDate.value = "";

        if (filterSort)
            filterSort.value = "newest";

        reloadAllBookingSections();

    });

}


// ==========================================
// APPLY FILTERS
// ==========================================

async function applyBookingFilters() {

    const collections = [
        "packageBookings",
        "templeBookings",
        "wellBookings",
        "poojaBookings",
        "roomBookings",
        "cabBookings",
        "groupBookings"
    ];

    for (const collectionName of collections) {

        const divId =
            bookingSections[collectionName];

        if (!divId) continue;

        await filterCollection(
            collectionName,
            divId
        );

    }

}


// ==========================================
// FILTER ONE COLLECTION
// ==========================================

async function filterCollection(
    collectionName,
    divId
) {

    const box =
        document.getElementById(divId);

    if (!box) return;

    try {

        const snapshot =
            await getDocs(
                collection(db, collectionName)
            );

        let bookings = [];

        snapshot.forEach((bookingDoc) => {

            bookings.push({
                id: bookingDoc.id,
                data: bookingDoc.data()
            });

        });


        // ======================================
        // SEARCH
        // ======================================

        if (activeFilters.search) {

            bookings = bookings.filter(
                booking => {

                    const data =
                        booking.data;

                    const text = [

                        data.name,
                        data.customerName,
                        data.email,
                        data.customerEmail,
                        data.mobile,
                        data.customerMobile,
                        data.service,
                        data.package,
                        data.packageName,
                        data.poojaType

                    ]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase();

                    return text.includes(
                        activeFilters.search
                    );

                }
            );

        }


        // ======================================
        // STATUS
        // ======================================

        if (
            activeFilters.status !== "all"
        ) {

            bookings = bookings.filter(
                booking => {

                    const status =
                        String(
                            booking.data.status ||
                            "pending"
                        ).toLowerCase();

                    return status ===
                        activeFilters.status;

                }
            );

        }


        // ======================================
        // DATE
        // ======================================

        if (activeFilters.date) {

            bookings = bookings.filter(
                booking => {

                    const data =
                        booking.data;

                    const date =
                        data.travelDate ||
                        data.date ||
                        data.checkin ||
                        data.checkIn ||
                        "";

                    return String(date) ===
                        activeFilters.date;

                }
            );

        }


        // ======================================
        // SORT
        // ======================================

        bookings.sort((a, b) => {

            const dateA =
                getBookingDate(a.data);

            const dateB =
                getBookingDate(b.data);

            if (
                activeFilters.sort ===
                "oldest"
            ) {

                return dateA - dateB;

            }

            return dateB - dateA;

        });


        // ======================================
        // DISPLAY
        // ======================================

        if (bookings.length === 0) {

            box.innerHTML = `
                <div class="empty-msg">
                    No bookings match your filters.
                </div>
            `;

            return;

        }


        box.innerHTML = "";

        bookings.forEach(booking => {

            renderFilteredBookingCard(
                collectionName,
                booking.id,
                booking.data,
                box
            );

        });

    } catch (error) {

        console.error(
            "Filter error:",
            error
        );

        box.innerHTML = `
            <div class="empty-msg">
                Unable to filter bookings.
                <br><br>
                ${escapeAdminHtml(error.message)}
            </div>
        `;

    }

}


// ==========================================
// GET BOOKING DATE
// ==========================================

function getBookingDate(data) {

    const value =
        data.travelDate ||
        data.date ||
        data.checkin ||
        data.createdAt;

    if (!value) {
        return 0;
    }

    // Firebase Timestamp
    if (
        typeof value === "object" &&
        typeof value.toDate === "function"
    ) {

        return value.toDate().getTime();

    }

    const timestamp =
        new Date(value).getTime();

    return isNaN(timestamp)
        ? 0
        : timestamp;

}


// ==========================================
// RENDER FILTERED BOOKING CARD
// ==========================================

function renderFilteredBookingCard(
    collectionName,
    bookingId,
    data,
    box
) {

    const status =
        String(
            data.status || "pending"
        ).toLowerCase();

    const statusClass =
        getStatusClass(status);


    // PACKAGE BOOKING
    if (
        collectionName ===
        "packageBookings"
    ) {

        const packageName =
            data.packageName ||
            data.package ||
            "Package";

        const totalPrice =
            Number(
                data.totalPrice || 0
            );
        const checkin =
               data.checkInDate || data.checkin || "";

        const checkout =
          data.checkOutDate || data.checkout || "";

        const totalNights =
            Number(data.nights) || calculateNights(checkin, checkout);
 

        box.innerHTML += `

            <div class="admin-card package-card">

                <div class="admin-card-header">

                    <div>

                        <span class="booking-type">
                            PACKAGE BOOKING
                        </span>

                        <h3>
                            🧳 ${escapeAdminHtml(packageName)}
                        </h3>

                    </div>

                    <span class="${statusClass}">
                       ${escapeAdminHtml(String(status).toUpperCase())}
                    </span>

                </div>

                <hr>

                <p>
    <b>👤 Customer:</b>
    ${escapeAdminHtml(data.customerName || "-")}
</p>

<p>
    <b>📧 Email:</b>
    ${escapeAdminHtml(data.customerEmail || "-")}
</p>

<p>
    <b>📱 Mobile:</b>
    ${escapeAdminHtml(data.customerMobile || data.mobile || "-")}
</p>

<p>
    <b>👥 Persons:</b>
    ${escapeAdminHtml(data.persons || "-")}
</p>

<p>
    <b>📅 Travel Date:</b>
    ${escapeAdminHtml(data.travelDate || "-")}
</p>

<p>
    <b>⏰ Pickup Time:</b>
    ${escapeAdminHtml(data.pickupTime || "-")}
</p>

<p>
    <b>📍 Pickup Location:</b>
    ${escapeAdminHtml(data.pickupLocation || "-")}
</p>

<p>
    <b>📝 Special Request:</b>
    ${escapeAdminHtml(data.specialRequest || "None")}
</p>

                <div class="package-price">

                    Total Package:

                    <strong>
                        ₹${totalPrice.toLocaleString("en-IN")}
                    </strong>

                </div>

                <div class="booking-id">

                    <b>Booking ID:</b>

                    <span>
                        ${escapeAdminHtml(bookingId)}
                    </span>

                </div>

                <div class="package-actions">

                    <button
                        class="confirm-btn"
                        onclick="updateBookingStatus(
                            'packageBookings',
                            '${bookingId}',
                            'confirmed'
                        )">
                        ✅ Confirm
                    </button>

                    <button
                        class="cancel-btn"
                        onclick="updateBookingStatus(
                            'packageBookings',
                            '${bookingId}',
                            'cancelled'
                        )">
                        ❌ Cancel
                    </button>

                    <button
                        class="delete-btn"
                        onclick="deleteBooking(
                            'packageBookings',
                            '${bookingId}'
                        )">
                        🗑️ Delete
                    </button>

                </div>

            </div>

        `;

        return;
    }


    // ======================================
    // NORMAL BOOKINGS
    // ======================================

    box.innerHTML += `

        <div class="admin-card">

            <div class="admin-card-header">

                <div>

                    <span class="booking-type">
    ${escapeAdminHtml(data.service || collectionName)}
</span>

<h3>
    ${escapeAdminHtml(data.name || data.customerName || "Customer Booking")}
</h3>

                </div>

                <span class="${statusClass}">
                    ${escapeAdminHtml(String(status).toUpperCase())}
                </span>

            </div>

            <hr>

            <p>
    <b>👤 Customer:</b>
    ${escapeAdminHtml(data.name || data.customerName || "-")}
</p>

<p>
    <b>📧 Email:</b>
    ${escapeAdminHtml(data.customerEmail || data.email || "-")}
</p>

<p>
    <b>📱 Mobile:</b>
    ${escapeAdminHtml(data.mobile || data.customerMobile || "-")}
</p>

<p>
    <b>👥 Persons:</b>
    ${escapeAdminHtml(data.persons || "-")}
</p>

<p>
    <b>📅 Date:</b>
    ${escapeAdminHtml(data.date || data.travelDate || data.checkin || "-")}
</p>

<p>
    <b>⏰ Time:</b>
    ${escapeAdminHtml(data.time || data.pickupTime || "-")}
</p>

            ${renderExtraDetails(
                collectionName,
                data
            )}

            <div class="booking-id">

                <b>Booking ID:</b>

                <span>
                    ${bookingId}
                </span>

            </div>

            <div class="package-actions">

                <button
                    class="confirm-btn"
                    onclick="updateBookingStatus(
                        '${collectionName}',
                        '${bookingId}',
                        'confirmed'
                    )">
                    ✅ Confirm
                </button>

                <button
                    class="cancel-btn"
                    onclick="updateBookingStatus(
                        '${collectionName}',
                        '${bookingId}',
                        'cancelled'
                    )">
                    ❌ Cancel
                </button>

                <button
                    class="delete-btn"
                    onclick="deleteBooking(
                        '${collectionName}',
                        '${bookingId}'
                    )">
                    🗑️ Delete
                </button>

            </div>

        </div>

    `;

}
// ==========================================
// PACKAGE PRICE MANAGEMENT
// ==========================================

const pricingPackages = {
    normal: 6,
    medium: 10,
    premium: 6
};

function createPackagePriceFields() {

    const container = document.getElementById("packagePriceFields");

    if (!container) return;

    let html = "";

    for (const [packageName, maxPersons] of Object.entries(pricingPackages)) {

        const displayName =
            packageName.charAt(0).toUpperCase() + packageName.slice(1);

        html += `
            <div class="price-package-card">

                <h3>${displayName} Package</h3>

                <div class="price-input-grid">
        `;

        for (let person = 2; person <= maxPersons; person++) {

            html += `
                <div class="price-input-group">
                    <label for="price-${packageName}-person${person}">
                        ${person} Persons Price (₹)
                    </label>

                    <input
                        type="number"
                        id="price-${packageName}-person${person}"
                        min="0"
                        step="1"
                        placeholder="Enter price"
                    >
                </div>
            `;
        }

        html += `
                    <div class="price-input-group">
                        <label for="price-${packageName}-extraNight">
                            Extra Night Price (₹)
                        </label>

                        <input
                            type="number"
                            id="price-${packageName}-extraNight"
                            min="0"
                            step="1"
                            placeholder="Enter price"
                        >
                    </div>

                </div>
            </div>
        `;
    }

    container.innerHTML = html;
}

async function loadPackagePrices() {

    createPackagePriceFields();

    const priceRef = doc(db, "siteSettings", "packagePricing");

    try {

        const snapshot = await getDoc(priceRef);

        if (!snapshot.exists()) return;

        const data = snapshot.data();

        for (const [packageName, maxPersons] of Object.entries(pricingPackages)) {

            for (let person = 2; person <= maxPersons; person++) {

                const input = document.getElementById(
                    `price-${packageName}-person${person}`
                );

                const value = data[packageName]?.[`person${person}`];

                if (input && value !== undefined) {
                    input.value = value;
                }
            }

            const extraInput = document.getElementById(
                `price-${packageName}-extraNight`
            );

            const extraValue = data[packageName]?.extraNight;

            if (extraInput && extraValue !== undefined) {
                extraInput.value = extraValue;
            }
        }

    } catch (error) {

        console.error("Price loading error:", error);

        document.getElementById("priceSaveMessage").textContent =
            "Could not load prices. Please check your connection.";

    }
}


// ==========================================
// SAVE PACKAGE PRICES
// ==========================================

document.getElementById("savePackagePrices")?.addEventListener("click", async function () {

    const message = document.getElementById("priceSaveMessage");

    const payload = {};

    for (const [packageName, maxPersons] of Object.entries(pricingPackages)) {

        payload[packageName] = {};

        for (let person = 2; person <= maxPersons; person++) {

            const input = document.getElementById(
                `price-${packageName}-person${person}`
            );

            const value = input.value.trim();

            if (value === "" || !Number.isInteger(Number(value)) || Number(value) < 0) {

                message.textContent =
                    `Enter a valid price for ${packageName} ${person} persons.`;

                input.focus();
                return;
            }

            payload[packageName][`person${person}`] = Number(value);
        }

        const extraInput = document.getElementById(
            `price-${packageName}-extraNight`
        );

        const extraValue = extraInput.value.trim();

        if (extraValue === "" || !Number.isInteger(Number(extraValue)) || Number(extraValue) < 0) {

            message.textContent =
                `Enter a valid extra-night price for ${packageName}.`;

            extraInput.focus();
            return;
        }

        payload[packageName].extraNight = Number(extraValue);
    }

    try {

        this.disabled = true;
        this.textContent = "Saving...";

        payload.updatedAt = serverTimestamp();

        await setDoc(
            doc(db, "siteSettings", "packagePricing"),
            payload,
            { merge: true }
        );

        message.textContent = "Prices saved successfully!";

    } catch (error) {

        console.error("Price saving error:", error);

        message.textContent =
            "Unable to save prices. Check Firestore permissions.";

    } finally {

        this.disabled = false;
        this.textContent = "Save All Price Changes";

    }

});


// ==========================================
// RELOAD ALL BOOKINGS
// ==========================================

function reloadAllBookingSections() {

    loadPackageBookings();

    loadBookings(
        "templeBookings",
        "templeData"
    );

    loadBookings(
        "wellBookings",
        "wellData"
    );

    loadBookings(
        "poojaBookings",
        "poojaData"
    );

    loadBookings(
        "roomBookings",
        "roomData"
    );

    loadBookings(
        "cabBookings",
        "cabData"
    );

}