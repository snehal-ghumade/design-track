package com.designtrack.controller;

import com.designtrack.model.Designer;
import com.designtrack.repository.DesignerRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.Map;

@Slf4j
@RestController
@RequestMapping("/api/auth")
@CrossOrigin(origins = "*")
@RequiredArgsConstructor
public class AuthController {

    private final DesignerRepository designerRepo;

    @PostMapping("/signup")
    public ResponseEntity<?> signup(@RequestBody Map<String, String> body) {
        String email = body.getOrDefault("email", "").trim().toLowerCase();
        if (email.isEmpty() || designerRepo.findByEmail(email).isPresent()) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("error", "Email already registered"));
        }
        Designer d = new Designer();
        d.setName(body.getOrDefault("name", "Designer"));
        d.setStudioName(body.getOrDefault("studioName", "Design Studio"));
        d.setEmail(email);
        d.setPasswordHash(hash(body.getOrDefault("password", "")));
        Designer saved = designerRepo.save(d);
        log.info("New studio registered id={} email={}", saved.getId(), email);
        return ResponseEntity.ok(Map.of(
                "id", saved.getId(),
                "name", saved.getName(),
                "studioName", saved.getStudioName(),
                "email", saved.getEmail()
        ));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody Map<String, String> body) {
        String email = body.getOrDefault("email", "").trim().toLowerCase();
        String passwordHash = hash(body.getOrDefault("password", ""));
        return designerRepo.findByEmail(email)
                .filter(d -> d.getPasswordHash().equals(passwordHash))
                .map(d -> ResponseEntity.ok((Object) Map.of(
                        "id", d.getId(),
                        "name", d.getName(),
                        "studioName", d.getStudioName(),
                        "email", d.getEmail()
                )))
                .orElse(ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body(Map.of("error", "Invalid email or password")));
    }

    private String hash(String raw) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(raw.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(digest);
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }
}
