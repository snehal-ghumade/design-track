package com.designtrack.controller;

import com.designtrack.model.ChatMessage;
import com.designtrack.repository.ChatMessageRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/chat")
@CrossOrigin(origins = "*")
@RequiredArgsConstructor
public class ChatController {

    private final ChatMessageRepository chatRepo;

    @GetMapping
    public List<ChatMessage> list(@RequestParam String channelKey) {
        return chatRepo.findByChannelKeyOrderByCreatedAtAsc(channelKey);
    }

    @PostMapping
    public ChatMessage send(@RequestBody ChatMessage message) {
        return chatRepo.save(message);
    }
}
