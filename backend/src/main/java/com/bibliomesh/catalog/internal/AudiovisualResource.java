package com.bibliomesh.catalog.internal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "audiovisual_resources")
public class AudiovisualResource {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "school_id", nullable = false)
    private Long schoolId;

    @Column(name = "inscription_number", nullable = false, unique = true, length = 64)
    private String inscriptionNumber;

    @Column(name = "item_type", nullable = false, length = 80)
    private String itemType;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(length = 200)
    private String author;

    @Column(length = 200)
    private String publisher;

    @Column(length = 100)
    private String country;

    @Column(name = "publication_year", length = 32)
    private String publicationYear;

    public Long getId() { return id; }
    public Long getSchoolId() { return schoolId; }
    public String getInscriptionNumber() { return inscriptionNumber; }
    public String getItemType() { return itemType; }
    public String getDescription() { return description; }
    public String getAuthor() { return author; }
    public String getPublisher() { return publisher; }
    public String getCountry() { return country; }
    public String getPublicationYear() { return publicationYear; }

    public void setSchoolId(Long schoolId) { this.schoolId = schoolId; }
    public void setInscriptionNumber(String inscriptionNumber) { this.inscriptionNumber = inscriptionNumber; }
    public void setItemType(String itemType) { this.itemType = itemType; }
    public void setDescription(String description) { this.description = description; }
    public void setAuthor(String author) { this.author = author; }
    public void setPublisher(String publisher) { this.publisher = publisher; }
    public void setCountry(String country) { this.country = country; }
    public void setPublicationYear(String publicationYear) { this.publicationYear = publicationYear; }
}