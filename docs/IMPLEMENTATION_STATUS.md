# Kokan Rides implementation status

This branch begins a clean multi-app implementation on top of the existing partial repository.

## Scope
Customer Android app, Driver Android app, React/TypeScript Admin Console, Firebase Cloud Functions and Firestore security rules.

Launch categories: Bike, Auto, E-Rickshaw, private Car (4–5 seats), Taxi (passenger van/tempo). Payments: Cash and UPI. Languages: English, Hindi and Marathi. Region: Konkan, Maharashtra.

## Safety and production gates
Drivers require server-recorded admin approval before going online. Fare calculation, commission, ride transitions and payment verification must be server-authoritative. Do not ship private credentials or payment secrets in mobile apps. Pricing, commission, cancellation and night charges remain configurable until owner approval. SOS is not operational until its escalation workflow is configured and tested.

## Current state
Initial source scaffolding only. No production backend deployment, live maps/dispatch, payment integration, OTP flow, verified Android build, device test or Play Store release is claimed. Each must be implemented and tested before launch.
