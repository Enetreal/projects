
/* ==========================================
   EMMANUEL AKALAZU
   PROFESSIONAL PORTFOLIO JAVASCRIPT
========================================== */

document.addEventListener("DOMContentLoaded", function () {

    // 1. AUTOMATIC COPYRIGHT YEAR
    const year = document.getElementById("year");

    if (year) {
        year.textContent = new Date().getFullYear();
    }


    // 2. MOBILE NAVIGATION MENU
    const nav = document.querySelector(".nav");
    const navLinks = document.querySelector(".navlinks");

    if (nav && navLinks) {

        const menuButton = document.createElement("button");

        menuButton.className = "menu-toggle";
        menuButton.innerHTML = "☰";
        menuButton.setAttribute("aria-label", "Open navigation");
        menuButton.setAttribute("aria-expanded", "false");

        nav.appendChild(menuButton);

        menuButton.addEventListener("click", function () {

            const opened = navLinks.classList.toggle("active");

            menuButton.innerHTML = opened ? "✕" : "☰";

            menuButton.setAttribute("aria-expanded", opened);
            menuButton.setAttribute(
                "aria-label",
                opened ? "Close navigation" : "Open navigation"
            );

        });

        navLinks.querySelectorAll("a").forEach(function (link) {

            link.addEventListener("click", function () {

                navLinks.classList.remove("active");
                menuButton.innerHTML = "☰";
                menuButton.setAttribute("aria-expanded", "false");

            });

        });
    }


    // 3. ACTIVE NAVIGATION LINK
    const sections = document.querySelectorAll("main section[id]");
    const links = document.querySelectorAll(".navlinks a");

    function updateNavigation() {

        let current = "";

        sections.forEach(function (section) {

            const sectionTop = section.offsetTop - 160;
            const sectionBottom =
                sectionTop + section.offsetHeight;

            if (
                window.scrollY >= sectionTop &&
                window.scrollY < sectionBottom
            ) {
                current = section.id;
            }

        });

        links.forEach(function (link) {

            const active =
                link.getAttribute("href") === "#" + current;

            link.classList.toggle("active", active);

        });

    }

    window.addEventListener("scroll", updateNavigation);
    updateNavigation();


    // 4. SCROLL REVEAL ANIMATION
    const revealElements = document.querySelectorAll(
        ".section-head, .card, .job, .contact, .hero-card"
    );

    const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    if (reducedMotion || !("IntersectionObserver" in window)) {

        revealElements.forEach(function (element) {
            element.classList.add("visible");
        });

    } else {

        revealElements.forEach(function (element) {
            element.classList.add("reveal");
        });

        const observer = new IntersectionObserver(
            function (entries, observer) {

                entries.forEach(function (entry) {

                    if (entry.isIntersecting) {

                        entry.target.classList.add("visible");
                        observer.unobserve(entry.target);

                    }

                });

            },
            {
                threshold: 0.12
            }
        );

        revealElements.forEach(function (element) {
            observer.observe(element);
        });

    }


    // 5. HERO TYPING ANIMATION
    const heroText = document.querySelector(".hero h1 span");

    if (heroText && !reducedMotion) {

        const words = [
            "digital experiences.",
            "web applications.",
            "business solutions.",
            "modern websites."
        ];

        let wordIndex = 0;
        let charIndex = 0;
        let deleting = false;

        function typeAnimation() {

            const currentWord = words[wordIndex];

            if (deleting) {
                charIndex--;
            } else {
                charIndex++;
            }

            heroText.textContent =
                currentWord.substring(0, charIndex);

            let speed = deleting ? 45 : 90;

            if (!deleting && charIndex === currentWord.length) {
                deleting = true;
                speed = 1800;
            }

            if (deleting && charIndex === 0) {
                deleting = false;
                wordIndex = (wordIndex + 1) % words.length;
                speed = 400;
            }

            setTimeout(typeAnimation, speed);

        }

        typeAnimation();
    }


    // 6. BACK TO TOP BUTTON
    const topButton = document.createElement("button");

    topButton.className = "back-to-top";
    topButton.innerHTML = "↑";
    topButton.setAttribute("aria-label", "Back to top");

    document.body.appendChild(topButton);

    window.addEventListener("scroll", function () {

        if (window.scrollY > 450) {
            topButton.classList.add("show");
        } else {
            topButton.classList.remove("show");
        }

    });

    topButton.addEventListener("click", function () {

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });

    });


    // 7. PROJECT CARD HOVER EFFECT
    const projects = document.querySelectorAll(".project");

    projects.forEach(function (project) {

        project.addEventListener("mouseenter", function () {
            project.style.borderColor = "var(--accent)";
        });

        project.addEventListener("mouseleave", function () {
            project.style.borderColor = "var(--border)";
        });

    });


    // 8. EMAIL CONTACT
    const emailLinks = document.querySelectorAll(
        'a[href^="mailto:"]'
    );

    emailLinks.forEach(function (link) {

        link.addEventListener("click", function () {
            console.log("Opening email application...");
        });

    });


    // 9. CONSOLE WELCOME MESSAGE
    console.log(
        "%c Emmanuel Akalazu ",
        "background:#7295ff;color:#080b14;padding:10px;font-weight:bold;"
    );

    console.log(
        "Software Engineer | Web Developer | Digital Solutions"
    );

    console.log("Portfolio successfully initialized.");

});
