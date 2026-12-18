package com.designtrack.controller;

import com.designtrack.model.Friend;
import com.designtrack.repository.DesignerRepository;
import com.designtrack.repository.FriendRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Slf4j
@RestController
@RequestMapping("/api/friends")
@CrossOrigin(origins = "*")
@RequiredArgsConstructor
public class FriendController {

    private final FriendRepository friendRepo;
    private final DesignerRepository designerRepo;

    @GetMapping
    public List<Friend> list(@RequestParam Long userId) {
        return friendRepo.findByUserIdOrderByCreatedAtDesc(userId);
    }

    @PostMapping
    public Friend add(@RequestBody Friend friend) {
        String email = friend.getFriendEmail().trim().toLowerCase();
        friend.setFriendEmail(email);
        designerRepo.findByEmail(email).ifPresent(d -> {
            if (friend.getFriendName() == null || friend.getFriendName().isBlank()) {
                friend.setFriendName(d.getName());
            }
        });
        Friend saved = friendRepo.save(friend);
        log.info("Added friend userId={} friendEmail={}", saved.getUserId(), email);
        return saved;
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> remove(@PathVariable Long id) {
        friendRepo.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}
